package com.tasking.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import com.tasking.app.data.auth.GoogleSignInHelper
import com.tasking.app.ui.screens.AuthScreen
import com.tasking.app.ui.screens.MainShellScreen
import com.tasking.app.ui.theme.TasKingTheme
import kotlinx.coroutines.launch

/**
 * Main Compose Activity hosting real Google Sign-In authentication and the native TasKing workspace.
 */
class MainActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val app = application as TasKingApplication

        setContent {
            val session by app.store.session.collectAsState()
            val themeMode by app.store.themeMode.collectAsState()
            val scope = rememberCoroutineScope()
            var isSigningIn by remember { mutableStateOf(false) }
            var authError by remember { mutableStateOf<String?>(null) }

            TasKingTheme(themeMode = themeMode) {
                if (session == null) {
                    AuthScreen(
                        isLoading = isSigningIn,
                        errorMessage = authError,
                        onGoogleSignInClick = {
                            scope.launch {
                                isSigningIn = true
                                authError = null
                                val result = GoogleSignInHelper.signInWithGoogle(this@MainActivity)
                                result.onSuccess { firebaseUser ->
                                    app.store.onFirebaseUserSignedIn(firebaseUser)
                                }.onFailure { error ->
                                    authError = error.localizedMessage ?: "Échec de connexion Google."
                                }
                                isSigningIn = false
                            }
                        }
                    )
                } else {
                    MainShellScreen(
                        app = app,
                        session = session!!,
                        onSignOut = {
                            scope.launch {
                                GoogleSignInHelper.signOut(this@MainActivity)
                                app.store.clearSession()
                            }
                        }
                    )
                }
            }
        }
    }
}
