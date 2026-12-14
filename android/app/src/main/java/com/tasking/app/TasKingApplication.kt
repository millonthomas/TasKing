package com.tasking.app

import android.app.Application
import com.tasking.app.data.repository.TasKingStore
import com.tasking.app.notifications.ReminderScheduler

/**
 * Application entry point initializing the account-isolated TasKingStore and notification channels.
 */
class TasKingApplication : Application() {

    lateinit var store: TasKingStore
        private set

    override fun onCreate() {
        super.onCreate()
        store = TasKingStore(this)
        ReminderScheduler.ensureNotificationChannel(this)
    }
}
