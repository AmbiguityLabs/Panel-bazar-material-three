package com.panelbazaar.bd

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.fragment.app.Fragment
import com.google.android.material.progressindicator.CircularProgressIndicator

class LoadingScreen : Fragment() {

    private var statusTextView: TextView? = null
    private var progressIndicator: CircularProgressIndicator? = null
    private var pendingStatus: String? = null

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View = inflater.inflate(R.layout.fragment_loading_screen, container, false)

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        statusTextView = view.findViewById(R.id.loadingStatusText)
        progressIndicator = view.findViewById(R.id.loadingCircularIndicator)
        progressIndicator?.isIndeterminate = true

        val initialMessage = pendingStatus ?: arguments?.getString(ARG_STATUS_TEXT)
        if (!initialMessage.isNullOrBlank()) {
            statusTextView?.text = initialMessage
        }
    }

    override fun onDestroyView() {
        progressIndicator?.hide()
        statusTextView = null
        progressIndicator = null
        super.onDestroyView()
    }

    fun updateStatus(message: String) {
        pendingStatus = message
        if (isAdded && view != null) {
            statusTextView?.text = message
        }
    }

    fun setProgress(progress: Int?) {
        if (!isAdded || view == null) return
        val base = pendingStatus ?: arguments?.getString(ARG_STATUS_TEXT) ?: "Loading Storefront…"
        if (progress != null && progress in 1..99) {
            statusTextView?.text = "$base ($progress%)"
        } else {
            statusTextView?.text = base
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
