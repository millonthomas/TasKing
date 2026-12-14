package com.tasking.app.notifications

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import com.tasking.app.domain.logic.getTaskPrimaryDateMs
import com.tasking.app.domain.model.Task

object ReminderScheduler {
    const val CHANNEL_ID = "tasking_reminders"
    const val EXTRA_TASK_ID = "extra_task_id"
    const val EXTRA_TASK_TITLE = "extra_task_title"

    /**
     * Input: context - Android Context.
     * Output: Unit.
     * Goal: Register the high-priority TasKing reminders notification channel on Android 8+.
     */
    fun ensureNotificationChannel(context: Context) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channel = NotificationChannel(
            CHANNEL_ID,
            "Rappels TasKing",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "Notifications d'échéances, tâches planifiées et rappels récurrents."
        }
        manager.createNotificationChannel(channel)
    }

    /**
     * Input: context - Android Context, task - Task with optional reminderConfig.
     * Output: Unit.
     * Goal: Schedule a local reminder alarm respecting reminder offsetMinutesBefore.
     */
    fun scheduleReminderForTask(context: Context, task: Task) {
        val reminder = task.reminderConfig
        if (reminder == null || !reminder.enabled || task.isCompleted) {
            cancelReminderForTask(context, task.id)
            return
        }

        val anchorMs = getTaskPrimaryDateMs(task) ?: return
        val triggerAtMs = anchorMs - (reminder.offsetMinutesBefore * 60_000L)
        if (triggerAtMs <= System.currentTimeMillis()) return

        scheduleAtEpochMs(context, task.id, task.title, triggerAtMs)
    }

    /**
     * Input: context, taskId, taskTitle, triggerAtMs.
     * Output: Unit.
     * Goal: Schedule an inexact/exact-safe alarm used for initial reminders and Snooze delays.
     */
    fun scheduleAtEpochMs(context: Context, taskId: String, taskTitle: String, triggerAtMs: Long) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(context, ReminderReceiver::class.java).apply {
            putExtra(EXTRA_TASK_ID, taskId)
            putExtra(EXTRA_TASK_TITLE, taskTitle)
        }
        val pendingIntent = PendingIntent.getBroadcast(
            context,
            taskId.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        alarmManager.set(AlarmManager.RTC_WAKEUP, triggerAtMs, pendingIntent)
    }

    /**
     * Input: context - Android Context, taskId - Task identifier.
     * Output: Unit.
     * Goal: Cancel any pending reminder notification when a task is completed or deleted.
     */
    fun cancelReminderForTask(context: Context, taskId: String) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(context, ReminderReceiver::class.java)
        val pendingIntent = PendingIntent.getBroadcast(
            context,
            taskId.hashCode(),
            intent,
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
        )
        if (pendingIntent != null) {
            alarmManager.cancel(pendingIntent)
        }
    }
}
