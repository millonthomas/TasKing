package com.tasking.app.notifications

import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.tasking.app.TasKingApplication
import com.tasking.app.widget.TasKingGlanceWidget
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/**
 * Handles Complete and Snooze notification action buttons directly in the background.
 */
class SnoozeActionReceiver : BroadcastReceiver() {

    companion object {
        const val ACTION_COMPLETE = "com.tasking.app.ACTION_COMPLETE_TASK"
        const val ACTION_SNOOZE_15M = "com.tasking.app.ACTION_SNOOZE_15M"
        const val ACTION_SNOOZE_1H = "com.tasking.app.ACTION_SNOOZE_1H"
    }

    /**
     * Input: context - Android Context, intent - Action intent carrying task ID & title.
     * Output: Unit.
     * Goal: Execute task completion or reschedule snoozed reminder without opening the app.
     */
    override fun onReceive(context: Context, intent: Intent) {
        val taskId = intent.getStringExtra(ReminderScheduler.EXTRA_TASK_ID) ?: return
        val taskTitle = intent.getStringExtra(ReminderScheduler.EXTRA_TASK_TITLE) ?: "Tâche"
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.cancel(taskId.hashCode())

        when (intent.action) {
            ACTION_COMPLETE -> {
                val app = context.applicationContext as TasKingApplication
                app.store.completeTaskById(taskId)
                CoroutineScope(Dispatchers.IO).launch {
                    TasKingGlanceWidget.refreshAll(context)
                }
            }
            ACTION_SNOOZE_15M -> {
                ReminderScheduler.scheduleAtEpochMs(
                    context,
                    taskId,
                    taskTitle,
                    System.currentTimeMillis() + 15 * 60_000L
                )
            }
            ACTION_SNOOZE_1H -> {
                ReminderScheduler.scheduleAtEpochMs(
                    context,
                    taskId,
                    taskTitle,
                    System.currentTimeMillis() + 60 * 60_000L
                )
            }
        }
    }
}
