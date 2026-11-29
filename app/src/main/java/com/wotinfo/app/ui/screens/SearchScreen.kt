package com.wotinfo.app.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Clear
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.wotinfo.app.data.Region
import com.wotinfo.app.ui.AppViewModel
import com.wotinfo.app.ui.components.GlassCard
import com.wotinfo.app.ui.components.HoloTank
import com.wotinfo.app.ui.components.Pill
import com.wotinfo.app.ui.components.SectionTitle
import com.wotinfo.app.ui.components.rememberEntryProgress
import com.wotinfo.app.ui.theme.Pal

@Composable
fun Modifier.entrance(index: Int): Modifier {
    val p = rememberEntryProgress(Unit, 650, delayMs = (index * 70).coerceAtMost(700))
    return this.graphicsLayer {
        alpha = p
        translationY = (1f - p) * 80f
        rotationX = (1f - p) * 35f
        cameraDistance = 12f * density
    }
}

@Composable
fun SearchScreen(vm: AppViewModel) {
    var showKey by remember { mutableStateOf(!vm.hasAppId) }
    val inf = rememberInfiniteTransition(label = "title")
    val glow by inf.animateFloat(8f, 26f, infiniteRepeatable(tween(1800, easing = LinearEasing), RepeatMode.Reverse), label = "glow")

    Column(
        Modifier
            .fillMaxSize()
            .statusBarsPadding()
            .navigationBarsPadding()
            .imePadding()
            .padding(horizontal = 18.dp),
    ) {
        Row(Modifier.fillMaxWidth().padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("v1.0 · TACTICAL STATS", style = MaterialTheme.typography.labelSmall, color = Pal.TextFaint)
            Spacer(Modifier.weight(1f))
            IconButton(onClick = { showKey = true }) {
                Icon(Icons.Filled.Lock, contentDescription = "API key", tint = if (vm.hasAppId) Pal.TextDim else Pal.Amber)
            }
        }

        val compact = vm.query.isNotBlank()
        AnimatedVisibility(!compact) {
            HoloTank(Modifier.fillMaxWidth().height(230.dp))
        }
        Text(
            "TANK INTEL",
            modifier = Modifier.fillMaxWidth(),
            textAlign = TextAlign.Center,
            style = MaterialTheme.typography.displayLarge.copy(
                fontSize = if (compact) 30.sp else 42.sp,
                letterSpacing = 6.sp,
                shadow = Shadow(Pal.Cyan.copy(alpha = 0.8f), Offset.Zero, glow),
            ),
            color = Pal.Text,
        )
        Text(
            "Commander performance dossier",
            modifier = Modifier.fillMaxWidth(),
            textAlign = TextAlign.Center,
            style = MaterialTheme.typography.bodyMedium,
            color = Pal.TextDim,
        )
        Spacer(Modifier.height(18.dp))

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            Region.entries.forEach { r ->
                Pill(r.label, vm.region == r, { vm.selectRegion(r) }, modifier = Modifier.weight(1f))
            }
        }
        Spacer(Modifier.height(12.dp))

        OutlinedTextField(
            value = vm.query,
            onValueChange = vm::onQuery,
            modifier = Modifier.fillMaxWidth(),
            singleLine = true,
            placeholder = { Text("Search commander nickname…", color = Pal.TextFaint) },
            leadingIcon = { Icon(Icons.Filled.Search, null, tint = Pal.Cyan) },
            trailingIcon = {
                when {
                    vm.searching -> CircularProgressIndicator(Modifier.size(20.dp), color = Pal.Cyan, strokeWidth = 2.dp)
                    vm.query.isNotEmpty() -> IconButton(onClick = { vm.onQuery("") }) { Icon(Icons.Filled.Clear, "Clear", tint = Pal.TextDim) }
                }
            },
            shape = RoundedCornerShape(18.dp),
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
            keyboardActions = KeyboardActions(onSearch = {
                vm.results.firstOrNull()?.let { vm.open(vm.region, it.accountId, it.nickname) }
            }),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = Pal.Cyan,
                unfocusedBorderColor = Pal.GlassEdge,
                focusedContainerColor = Color(0x1A3CF0FF),
                unfocusedContainerColor = Pal.Glass,
                cursorColor = Pal.Cyan,
                focusedTextColor = Pal.Text,
                unfocusedTextColor = Pal.Text,
            ),
        )

        if (!vm.hasAppId) {
            Spacer(Modifier.height(10.dp))
            GlassCard(Modifier.fillMaxWidth().clickable { showKey = true }, accent = Pal.Amber) {
                Text("Wargaming API key needed", style = MaterialTheme.typography.titleMedium, color = Pal.Amber)
                Text("Tap here to paste your application_id from developers.wargaming.net.", style = MaterialTheme.typography.bodyMedium, color = Pal.TextDim)
            }
        }
        vm.searchError?.let {
            Spacer(Modifier.height(8.dp))
            Text(it, color = Pal.Magenta, style = MaterialTheme.typography.bodyMedium)
        }

        LazyColumn(Modifier.fillMaxWidth().weight(1f), contentPadding = androidx.compose.foundation.layout.PaddingValues(vertical = 12.dp)) {
            if (vm.query.isBlank() && vm.recents.isNotEmpty()) {
                item { SectionTitle("Recent commanders", accent = Pal.Amber) }
                itemsIndexed(vm.recents, key = { _, r -> "r${r.region}${r.accountId}" }) { i, r ->
                    PlayerRow(r.nickname, r.region.label, i, Pal.Amber) { vm.open(r.region, r.accountId, r.nickname) }
                }
            }
            itemsIndexed(vm.results, key = { _, h -> "h${h.accountId}" }) { i, h ->
                PlayerRow(h.nickname, vm.region.label, i, Pal.Cyan) { vm.open(vm.region, h.accountId, h.nickname) }
            }
        }
    }

    if (showKey) {
        AppIdDialog(
            initial = vm.currentAppId(),
            onDismiss = { showKey = false },
            onSave = { vm.saveAppId(it); showKey = false },
        )
    }
}

@Composable
private fun PlayerRow(nick: String, region: String, index: Int, accent: Color, onClick: () -> Unit) {
    GlassCard(
        Modifier
            .fillMaxWidth()
            .padding(vertical = 5.dp)
            .entrance(index)
            .clickable(onClick = onClick),
        accent = accent,
        contentPadding = 12.dp,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier
                    .size(40.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(Brush.linearGradient(listOf(accent.copy(alpha = 0.5f), accent.copy(alpha = 0.1f))))
                    .border(1.dp, accent, RoundedCornerShape(12.dp)),
                contentAlignment = Alignment.Center,
            ) {
                Text(nick.take(1).uppercase(), color = Pal.Text, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Black))
            }
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(nick, style = MaterialTheme.typography.titleMedium, color = Pal.Text, maxLines = 1)
                Text("$region server", style = MaterialTheme.typography.bodyMedium.copy(fontSize = 12.sp), color = Pal.TextDim)
            }
            Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, tint = accent)
        }
    }
}

@Composable
private fun AppIdDialog(initial: String, onDismiss: () -> Unit, onSave: (String) -> Unit) {
    var text by remember { mutableStateOf(initial) }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Pal.Panel,
        title = { Text("Wargaming application ID", color = Pal.Text) },
        text = {
            Column {
                Text(
                    "Create a free 'Mobile' application at developers.wargaming.net and paste its application_id here. " +
                        "It is stored only on this device.",
                    color = Pal.TextDim, style = MaterialTheme.typography.bodyMedium,
                )
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(
                    value = text,
                    onValueChange = { text = it.trim() },
                    singleLine = true,
                    placeholder = { Text("e.g. 0123456789abcdef0123456789abcdef") },
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = Pal.Cyan, unfocusedBorderColor = Pal.GlassEdge,
                        focusedTextColor = Pal.Text, unfocusedTextColor = Pal.Text, cursorColor = Pal.Cyan,
                    ),
                )
            }
        },
        confirmButton = { TextButton(onClick = { onSave(text) }) { Text("SAVE", color = Pal.Cyan) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("CANCEL", color = Pal.TextDim) } },
    )
}
