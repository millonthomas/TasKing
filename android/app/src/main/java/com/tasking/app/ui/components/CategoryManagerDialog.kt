package com.tasking.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.tasking.app.domain.model.Category
import com.tasking.app.ui.theme.CategoryPaletteHex
import com.tasking.app.ui.theme.parseHexColor
import java.time.Instant
import java.util.UUID

/**
 * Input: categories, onCreate, onDelete, onDismiss.
 * Output: Dialog to create color-coded categories and delete existing ones.
 * Goal: Mirror Web CategoryManagerModal natively in Compose.
 */
@Composable
fun CategoryManagerDialog(
    categories: List<Category>,
    onCreate: (Category) -> Unit,
    onDelete: (String) -> Unit,
    onDismiss: () -> Unit
) {
    var name by remember { mutableStateOf("") }
    var selectedHex by remember { mutableStateOf(CategoryPaletteHex.first()) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Catégories", fontWeight = FontWeight.Bold) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Nouvelle catégorie") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    CategoryPaletteHex.forEach { hex ->
                        val isSelected = selectedHex == hex
                        Box(
                            modifier = Modifier
                                .size(28.dp)
                                .clip(CircleShape)
                                .background(parseHexColor(hex))
                                .then(
                                    if (isSelected) Modifier.border(2.5.dp, MaterialTheme.colorScheme.onSurface, CircleShape)
                                    else Modifier
                                )
                                .clickable { selectedHex = hex }
                        )
                    }
                }

                Button(
                    onClick = {
                        if (name.isNotBlank()) {
                            val nowIso = Instant.now().toString()
                            onCreate(
                                Category(
                                    id = UUID.randomUUID().toString(),
                                    name = name.trim(),
                                    color = selectedHex,
                                    order = categories.size,
                                    createdAt = nowIso,
                                    updatedAt = nowIso
                                )
                            )
                            name = ""
                        }
                    },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Ajouter la catégorie")
                }

                categories.forEach { cat ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(12.dp)
                                    .clip(CircleShape)
                                    .background(parseHexColor(cat.color))
                            )
                            Text(cat.name, style = MaterialTheme.typography.bodyMedium)
                        }
                        IconButton(onClick = { onDelete(cat.id) }) {
                            Icon(Icons.Default.Delete, contentDescription = "Supprimer ${cat.name}")
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) { Text("Fermer") }
        }
    )
}
