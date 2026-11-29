package com.wotinfo.app.ui

import android.app.Application
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.wotinfo.app.data.PlayerHit
import com.wotinfo.app.data.PlayerProfile
import com.wotinfo.app.data.RecentPlayer
import com.wotinfo.app.data.Region
import com.wotinfo.app.data.Repository
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

sealed interface ProfileState {
    data object Loading : ProfileState
    data class Error(val message: String) : ProfileState
    data class Ready(val profile: PlayerProfile) : ProfileState
}

data class OpenPlayer(val region: Region, val accountId: Long, val nickname: String)

class AppViewModel(app: Application) : AndroidViewModel(app) {
    val repo = Repository(app)

    var region by mutableStateOf(repo.region)
        private set
    var query by mutableStateOf("")
        private set
    var results by mutableStateOf<List<PlayerHit>>(emptyList())
        private set
    var searching by mutableStateOf(false)
        private set
    var searchError by mutableStateOf<String?>(null)
        private set
    var recents by mutableStateOf(repo.recents())
        private set
    var hasAppId by mutableStateOf(repo.appId.isNotBlank())
        private set

    var openPlayer by mutableStateOf<OpenPlayer?>(null)
        private set
    var profile by mutableStateOf<ProfileState>(ProfileState.Loading)
        private set

    private var searchJob: Job? = null
    private var loadJob: Job? = null

    fun currentAppId() = repo.appId

    fun saveAppId(id: String) {
        repo.appId = id
        hasAppId = repo.appId.isNotBlank()
        if (query.isNotBlank()) onQuery(query)
    }

    fun selectRegion(r: Region) {
        region = r
        repo.region = r
        if (query.isNotBlank()) onQuery(query)
    }

    fun onQuery(q: String) {
        query = q
        searchJob?.cancel()
        searchError = null
        val trimmed = q.trim()
        if (trimmed.length < 3) {
            results = emptyList()
            searching = false
            return
        }
        searchJob = viewModelScope.launch {
            searching = true
            delay(350)
            try {
                results = repo.api.searchPlayers(region, trimmed)
                if (results.isEmpty()) searchError = "No commanders found on ${region.label}."
            } catch (e: Exception) {
                if (e is kotlinx.coroutines.CancellationException) throw e
                results = emptyList()
                searchError = e.message
            } finally {
                if (isActive) searching = false
            }
        }
    }

    fun open(region: Region, accountId: Long, nickname: String) {
        openPlayer = OpenPlayer(region, accountId, nickname)
        repo.addRecent(RecentPlayer(region, accountId, nickname))
        recents = repo.recents()
        load()
    }

    fun reload() = load()

    private fun load() {
        val p = openPlayer ?: return
        loadJob?.cancel()
        profile = ProfileState.Loading
        loadJob = viewModelScope.launch {
            profile = try {
                ProfileState.Ready(repo.loadProfile(p.region, p.accountId))
            } catch (e: Exception) {
                if (e is kotlinx.coroutines.CancellationException) throw e
                ProfileState.Error(e.message ?: "Something went wrong.")
            }
        }
    }

    fun closePlayer() {
        loadJob?.cancel()
        openPlayer = null
    }
}
