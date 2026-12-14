package com.tasking.app.domain.model

import kotlinx.serialization.Serializable

/**
 * Category domain model representing a user-defined color-coded task folder.
 */
@Serializable
data class Category(
    val id: String,
    val name: String,
    val color: String,
    val icon: String = "folder",
    val order: Int = 0,
    val createdAt: String,
    val updatedAt: String
)
