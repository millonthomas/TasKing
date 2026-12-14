package com.tasking.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import com.tasking.app.ui.screens.AuthScreen
import com.tasking.app.ui.screens.MainShellScreen
import com.tasking.app.ui.theme.TasKingTheme

/**
 * Main Compose Activity hosting authentication gate and native TasKing workspace.
 */
class MainActivity : ComponentActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val app = application as TasKingApplication

        setContent {
            val session by app.store.session.collectAsState()
            val themeMode by app.store.themeMode.collectAsState()

            TasKingTheme(themeMode = themeMode) {
                if (session == null) {
                    AuthScreen(
                        onSignIn = { email, displayName ->
                            app.store.signIn(email, displayName)
                        }
                    )
                } else {
                    MainShellScreen(
                        app = app,
                        session = session!!
                    )
                }
            }
        }
    }
}
