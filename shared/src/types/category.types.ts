/**
 * Category domain type representing a user-defined folder/label for organizing tasks.
 */
export interface Category {
  id: string;
  name: string;
  color: string;
  icon: string;
  order: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * Payload required to create a new category.
 */
export interface CreateCategoryInput {
  name: string;
  color: string;
  icon?: string;
  order?: number;
}

/**
 * Payload for updating an existing category.
 */
export interface UpdateCategoryInput {
  name?: string;
  color?: string;
  icon?: string;
  order?: number;
}
