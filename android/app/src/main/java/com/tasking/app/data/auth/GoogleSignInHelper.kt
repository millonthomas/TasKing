package com.tasking.app.data.auth

import android.content.Context
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import kotlinx.coroutines.tasks.await
import java.security.MessageDigest
import java.util.UUID

/**
 * Native Android Google Sign-In authenticator powered by Credential Manager + Firebase Auth.
 */
object GoogleSignInHelper {

    /**
     * Input: context - Activity context used to present the system Google account picker.
     * Output: Resolved Firebase default_web_client_id string resource generated from google-services.json.
     * Goal: Retrieve the OAuth 2.0 Web Client ID dynamically without hardcoding credentials in Kotlin source.
     */
    private fun resolveWebClientId(context: Context): String {
        val resId = context.resources.getIdentifier("default_web_client_id", "string", context.packageName)
        require(resId != 0) {
            "Configuration Firebase manquante (default_web_client_id introuvable dans google-services.json)."
        }
        return context.getString(resId)
    }

    /**
     * Input: rawNonce - Cryptographically random nonce string.
     * Output: SHA-256 hex digest passed to Google Sign-In to protect against replay attacks.
     * Goal: Enforce nonce-bound ID token verification during Google Sign-In.
     */
    private fun sha256Hex(rawNonce: String): String {
        val bytes = MessageDigest.getInstance("SHA-256").digest(rawNonce.toByteArray())
        return bytes.joinToString("") { "%02x".format(it) }
    }

    /**
     * Input: activityContext - Foreground Activity context required by Android Credential Manager.
     * Output: Result containing the authenticated FirebaseUser or a user-friendly French error.
     * Goal: Display the real Android Google Account selector and authenticate into Firebase Auth.
     */
    suspend fun signInWithGoogle(activityContext: Context): Result<FirebaseUser> {
        return try {
            val webClientId = resolveWebClientId(activityContext)
            val hashedNonce = sha256Hex(UUID.randomUUID().toString())

            val googleSignInOption = GetSignInWithGoogleOption.Builder(webClientId)
                .setNonce(hashedNonce)
                .build()

            val request = GetCredentialRequest.Builder()
                .addCredentialOption(googleSignInOption)
                .build()

            val credentialManager = CredentialManager.create(activityContext)
            val response = credentialManager.getCredential(
                context = activityContext,
                request = request
            )

            val credential = response.credential
            if (credential !is CustomCredential ||
                credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
            ) {
                return Result.failure(IllegalStateException("Type d'identifiant Google non reconnu."))
            }

            val googleIdTokenCredential = GoogleIdTokenCredential.createFrom(credential.data)
            val firebaseCredential = GoogleAuthProvider.getCredential(googleIdTokenCredential.idToken, null)
            val authResult = FirebaseAuth.getInstance().signInWithCredential(firebaseCredential).await()
            val firebaseUser = authResult.user
                ?: return Result.failure(IllegalStateException("Utilisateur Firebase introuvable après connexion."))

            Result.success(firebaseUser)
        } catch (cancelled: GetCredentialCancellationException) {
            Result.failure(Exception("Connexion Google annulée."))
        } catch (noCred: NoCredentialException) {
            Result.failure(Exception("Aucun compte Google disponible sur cet appareil. Ajoutez un compte Google dans les paramètres Android."))
        } catch (error: Exception) {
            Result.failure(Exception("Échec de la connexion Google : ${error.localizedMessage ?: error.javaClass.simpleName}"))
        }
    }

    /**
     * Input: context - Android Context.
     * Output: Unit.
     * Goal: Sign out of Firebase Auth and clear Credential Manager state so the user can pick another Google account cleanly.
     */
    suspend fun signOut(context: Context) {
        runCatching { FirebaseAuth.getInstance().signOut() }
        runCatching {
            CredentialManager.create(context).clearCredentialState(ClearCredentialStateRequest())
        }
    }
}
