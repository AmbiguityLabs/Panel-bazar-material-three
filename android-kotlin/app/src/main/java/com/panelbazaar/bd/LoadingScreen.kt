package com.panelbazaar.bd

import android.os.Bundle
import android.view.View
import android.widget.TextView
import androidx.fragment.app.Fragment
import com.google.android.material.progressindicator.CircularProgressIndicator

class LoadingScreen : Fragment(R.layout.fragment_loading_screen) {

    private var statusTextView: TextView? = null
    private var progressIndicator: CircularProgressIndicator? = null
    private var pendingStatus: String? = null

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        statusTextView = view.findViewById(R.id.loadingStatusText)
        progressIndicator = view.findViewById(R.id.loadingCircularIndicator)

        val initialMessage = pendingStatus ?: arguments?.getString(ARG_STATUS_TEXT)
        if (!initialMessage.isNullOrBlank()) {
            statusTextView?.text = initialMessage
        }
    }

    override fun onDestroyView() {
        statusTextView = null
        progressIndicator = null
        super.onDestroyView()
    }

    fun updateStatus(message: String) {
        pendingStatus = message
        statusTextView?.text = message
    }

    fun setProgress(progress: Int?) {
        val indicator = progressIndicator ?: return
        if (progress == null || progress <= 0 || progress >= 100) {
            if (!indicator.isIndeterminate) {
                val wasVisible = indicator.visibility == View.VISIBLE
                if (wasVisible) indicator.visibility = View.INVISIBLE
                indicator.isIndeterminate = true
                if (wasVisible) indicator.visibility = View.VISIBLE
            }
        } else {
            indicator.setProgressCompat(progress.coerceIn(1, 99), true)
        }
    }

    companion object {
        const val TAG = "LoadingScreenFragment"
        private const val ARG_STATUS_TEXT = "arg_status_text"

        fun newInstance(statusText: String = "Instant Digital Store & Key Vault"): LoadingScreen {
            return LoadingScreen().apply {
                arguments = Bundle().apply {
                    putString(ARG_STATUS_TEXT, statusText)
                }
            }
        }
    }
}
