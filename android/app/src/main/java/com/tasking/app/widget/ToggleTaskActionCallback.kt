package com.tasking.app.widget

import android.content.Context
import androidx.glance.GlanceId
import androidx.glance.action.ActionParameters
import androidx.glance.appwidget.action.ActionCallback
import com.tasking.app.TasKingApplication

/**
 * Glance ActionCallback invoked when a user taps a task checkbox directly on the Pixel 9a home-screen widget.
 */
class ToggleTaskActionCallback : ActionCallback {

    companion object {
        val TASK_ID_KEY = ActionParameters.Key<String>("task_id")
    }

    /**
     * Input: context, glanceId, parameters containing TASK_ID_KEY.
     * Output: Unit (completes task and refreshes all home-screen widgets).
     * Goal: Enable one-tap task completion directly from any TasKing Android widget.
     */
    override suspend fun onAction(
        context: Context,
        glanceId: GlanceId,
        parameters: ActionParameters
    ) {
        val taskId = parameters[TASK_ID_KEY] ?: return
        val app = context.applicationContext as TasKingApplication
        app.store.completeTaskById(taskId)
        TasKingGlanceWidget.refreshAll(context)
    }
}
