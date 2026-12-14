package com.tasking.app.notifications

import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat
import com.tasking.app.MainActivity
import com.tasking.app.R

/**
 * BroadcastReceiver posting a rich TasKing reminder notification with instant Complete & Snooze actions.
 */
class ReminderReceiver : BroadcastReceiver() {

    /**
     * Input: context - Broadcast context, intent - Contains task ID and title extras.
     * Output: Unit (posts Android notification).
     * Goal: Alert the user about an upcoming task with one-tap Complete, +15 min, and +1h Snooze buttons.
     */
    override fun onReceive(context: Context, intent: Intent) {
        val taskId = intent.getStringExtra(ReminderScheduler.EXTRA_TASK_ID) ?: return
        val taskTitle = intent.getStringExtra(ReminderScheduler.EXTRA_TASK_TITLE) ?: "Tâche TasKing"

        ReminderScheduler.ensureNotificationChannel(context)

        val openAppIntent = PendingIntent.getActivity(
            context,
            taskId.hashCode(),
            Intent(context, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val completeIntent = PendingIntent.getBroadcast(
            context,
            (taskId + "_done").hashCode(),
            Intent(context, SnoozeActionReceiver::class.java).apply {
                action = SnoozeActionReceiver.ACTION_COMPLETE
                putExtra(ReminderScheduler.EXTRA_TASK_ID, taskId)
                putExtra(ReminderScheduler.EXTRA_TASK_TITLE, taskTitle)
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val snooze15Intent = PendingIntent.getBroadcast(
            context,
            (taskId + "_15m").hashCode(),
            Intent(context, SnoozeActionReceiver::class.java).apply {
                action = SnoozeActionReceiver.ACTION_SNOOZE_15M
                putExtra(ReminderScheduler.EXTRA_TASK_ID, taskId)
                putExtra(ReminderScheduler.EXTRA_TASK_TITLE, taskTitle)
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val snooze1hIntent = PendingIntent.getBroadcast(
            context,
            (taskId + "_1h").hashCode(),
            Intent(context, SnoozeActionReceiver::class.java).apply {
                action = SnoozeActionReceiver.ACTION_SNOOZE_1H
                putExtra(ReminderScheduler.EXTRA_TASK_ID, taskId)
                putExtra(ReminderScheduler.EXTRA_TASK_TITLE, taskTitle)
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(context, ReminderScheduler.CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle("Rappel TasKing")
            .setContentText(taskTitle)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(openAppIntent)
            .addAction(0, "Terminer", completeIntent)
            .addAction(0, "+15 min", snooze15Intent)
            .addAction(0, "+1 heure", snooze1hIntent)
            .build()

        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.notify(taskId.hashCode(), notification)
    }
}
