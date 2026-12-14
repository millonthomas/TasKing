export type WidgetGroupBy = 'urgency' | 'category' | 'type' | 'none';

export interface WidgetConfig {
  id: string;
  name: string;
  selectedCategoryIds: string[];
  selectedTaskIds: string[];
  excludedTaskIds: string[];
  includeCompleted: boolean;
  groupBy: WidgetGroupBy;
  androidAppWidgetId: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateWidgetConfigInput {
  name: string;
  selectedCategoryIds?: string[];
  selectedTaskIds?: string[];
  excludedTaskIds?: string[];
  includeCompleted?: boolean;
  groupBy?: WidgetGroupBy;
  androidAppWidgetId?: number | null;
}

export interface UpdateWidgetConfigInput {
  name?: string;
  selectedCategoryIds?: string[];
  selectedTaskIds?: string[];
  excludedTaskIds?: string[];
  includeCompleted?: boolean;
  groupBy?: WidgetGroupBy;
  androidAppWidgetId?: number | null;
}
