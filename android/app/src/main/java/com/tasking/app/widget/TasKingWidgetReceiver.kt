package com.tasking.app.widget

import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver

/**
 * AppWidgetReceiver binding the Android launcher widget host to TasKingGlanceWidget.
 */
class TasKingWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = TasKingGlanceWidget()
}
