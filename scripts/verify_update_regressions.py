#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Stable regression entry point for the fork's desktop update capability."""

import argparse
import ast
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
SUITES = (
    "tests/unit/cli/test_cli_update.py",
    "tests/unit/cli/test_uninstall_cmd.py",
    "tests/unit/app/test_expert_repair.py",
    "tests/unit/app/test_expert_publication.py",
    "tests/unit/app/test_expert_packages.py",
    "tests/unit/agents/builtin_mcp/test_neqsim_download.py",
    "tests/unit/tauri/test_desktop_icons.py",
    "tests/unit/tauri/test_macos_dmg.py",
    "tests/unit/tauri/test_macos_dmg_native.py",
    "tests/unit/tauri/test_desktop_sqlite_paths.py",
    "tests/unit/app/test_console_static_security.py",
    "tests/unit/tauri/test_update_release_contract.py",
    "tests/unit/tauri/test_incremental_update_regressions.py",
    "tests/unit/tauri/test_component_release.py",
    "tests/unit/tauri/test_component_updater.py",
    "tests/unit/tauri/test_component_client.py",
    "tests/unit/tauri/test_component_service.py",
    "tests/unit/tauri/test_component_artifacts.py",
    "tests/unit/tauri/test_component_manifest_validation.py",
    "tests/unit/tauri/test_windows_update_assistant_contract.py",
    "tests/unit/tauri/test_desktop_workflows.py",
    "tests/unit/tauri/test_desktop_layer_layout.py",
    "tests/unit/tauri/test_stage_desktop_components.py",
    "tests/unit/tauri/test_plugin_payload_completeness.py",
    "tests/unit/app/test_desktop_update_manifest.py",
    "tests/unit/verify/test_prepare_core_release.py",
    "tests/unit/verify/test_release_workflow_safety.py",
    "tests/unit/tauri/test_installed_component_upgrade.py",
    "tests/unit/tauri/test_component_update_preview.py",
    "tests/unit/tauri/test_desktop_host_receipt.py",
    "tests/unit/verify/test_component_publication_checkpoint.py",
    "tests/unit/verify/test_component_artifact_transfer.py",
    "tests/unit/verify/test_market_catalog_retry.py",
    "tests/unit/verify/test_parallel_plugin_version_push.py",
    "tests/unit/tauri/test_stage_officecli.py",
    "tests/unit/tauri/test_ugsci_release_data.py",
    "tests/unit/tauri/test_storage_capacity_publication.py",
    "tests/unit/tauri/test_backend_guard.py",
    "tests/unit/app/routers/test_plugins_router.py",
    "tests/unit/plugins/test_download_catalog.py",
    "tests/unit/plugins/test_official_channel_bundle.py",
    "tests/unit/plugins/test_plugin_config_update.py",
    "tests/unit/plugins/test_plugin_update_transactions.py",
    "tests/unit/plugins/test_manifest_dependencies.py",
    "tests/unit/plugins/test_loader_dep_probing.py",
    "tests/unit/plugins/test_plugin_process.py",
    "tests/unit/plugins/test_pawapp_listing.py",
    "tests/unit/pawapp/test_app_contract.py",
    "tests/unit/plugins/test_pawapp_service_lifecycle.py",
    "tests/unit/plugins/test_bundled_startup_safety.py",
    "tests/unit/app/routers/test_healthz.py",
    "tests/unit/app/test_plugin_startup_order.py",
    "tests/unit/tauri/test_desktop_dependency_lock.py",
    "tests/unit/tauri/test_pyinstaller_spec.py",
    "tests/unit/tauri/test_layered_channel_build.py",
    "tests/unit/pack/test_measure_desktop_footprint.py",
    "tests/unit/tauri/test_desktop_optional_ml.py",
    "tests/unit/tauri/test_entry.py",
    "tests/unit/tauri/test_desktop_python_cache.py",
    "tests/unit/tauri/test_component_compression.py",
    "tests/unit/tauri/test_windows_portable_installer_contract.py",
    "tests/unit/tauri/test_windows_legacy_installation.py",
    "tests/unit/plugins/test_bundle_marker_scan.py",
    "tests/unit/plugins/test_plugin_startup_perf.py",
    "tests/unit/tauri/test_windows_update_extraction.py",
    "tests/unit/tauri/test_windows_installer_io.py",
    "tests/unit/tauri/test_windows_setup_progress.py",
    "tests/unit/tauri/test_windows_setup_ui.py",
    "tests/unit/tauri/test_windows_webview_install.py",
    "tests/unit/tauri/test_desktop_scientific_pruning.py",
    "tests/unit/tauri/test_stage_python_runtime.py",
    "tests/unit/plugins/test_dependency_source_sync.py",
    "tests/unit/channels/test_channel_host.py",
    "tests/unit/harnesses/test_harness_dependency_profiles.py",
    "tests/unit/plugins/test_install_lock.py",
    "tests/unit/scripts/test_macos_packaging.py",
    "tests/unit/plugins/test_generate_plugin_metadata.py",
    "tests/unit/tauri/test_frozen_plugin_archive.py",
    "tests/unit/tauri/test_bundled_plugin_packaging.py",
    "tests/unit/verify/test_unit_sharding.py",
    "tests/unit/verify/test_app_market_catalog_recovery.py",
    "tests/unit/verify/test_installed_desktop_upgrade.py",
    "tests/unit/channels/test_isolated_channel_checkpoint.py",
    "tests/unit/test_installation_origin.py",
)
REQUIRED_CASES = {
    "tests/unit/cli/test_cli_update.py": {
        "test_oss_prerelease_selection_respects_cli_flag",
    },
    "tests/unit/tauri/test_component_manifest_validation.py": {
        "test_desktop_minimum_uses_python_release_order",
    },
    "tests/unit/tauri/test_windows_update_assistant_contract.py": {
        "test_compiled_assistant_accepts_deferred_setup_layout",
        "test_compiled_assistant_protected_install_and_cleanup_receipt",
        "test_compiled_interactive_installer_handoff",
        "test_compiled_automatic_update_health",
        "test_windows_update_style_and_scaled_controls",
        "test_protected_setup_commit_and_restore",
        "test_protected_update_launches_setup_directly",
        "test_compiled_assistant_wait_and_rollback_cleanup",
    },
    "tests/unit/tauri/test_desktop_host_receipt.py": (
        "test_release_receipt_is_checked_against_the_archive",
        "test_macos_verifies_executable_declared_by_archived_plist",
        "test_windows_rejects_wrong_cpu_and_records_payload_digest",
        "test_corrupt_macos_gzip_trailer_fails_verification",
        "test_changed_host_inputs_cannot_produce_receipt",
        "test_desktop_workflow_checks_and_archives_host_on_each_native_target",
    ),
    "tests/unit/tauri/test_component_update_preview.py": (
        "test_reports_signed_baselines_and_download_sizes",
        "test_rejects_invalid_signatures",
        "test_rejects_changed_historical_snapshot",
        "test_rejects_unexpected_change",
        "test_rejects_baseline_advance_during_build",
    ),
    "tests/unit/verify/test_component_publication_checkpoint.py": (
        "test_retry_accepts_verified_build_and_rejects_changes",
    ),
    "tests/unit/verify/test_component_artifact_transfer.py": (
        "test_rehearsal_upload_readback_and_retry",
    ),
    "tests/unit/verify/test_parallel_plugin_version_push.py": (
        "test_independent_reservation_retries_nonfastforward",
        "test_stale_prepared_package_requires_new_build",
    ),
    "tests/unit/plugins/test_download_catalog.py": (
        "test_catalog_readers_share_download_and_revalidate_expired_document",
    ),
    "tests/unit/verify/test_market_catalog_retry.py": (
        "test_published_window_rolls_without_changing_archives",
        "test_market_refresh_is_independent_from_desktop_promotion",
        "test_retry_reuses_actual_bytes_and_preserves_later_unrelated_entries",
        "test_retry_verifies_inputs_before_writing_online_catalog",
        "test_failed_catalog_job_can_rerun_without_rebuilding",
        "test_single_plugin_publisher_retires_only_by_request",
    ),
    "tests/unit/cli/test_uninstall_cmd.py": (
        "test_installer_upgrade_reuses_environment_with_plugin_dependency",
        "test_installer_reuse_tracks_project_python_range",
        "test_explicit_old_path_root_only_unregisters_bin",
        "test_uninstall_removes_only_matching_user_path_entries",
        "test_install_root_and_workspace_can_differ",
    ),
    "tests/unit/scripts/test_macos_packaging.py": (
        "test_launcher_uses_real_top_level_app",
        "test_signing_skips_debug_symbols_and_keeps_native_signatures",
    ),
    "tests/unit/plugins/test_generate_plugin_metadata.py": (
        "test_main_release_excludes_apps_and_preserves_independent_packing",
        "test_immutable_writer_verifies_stored_bytes",
    ),
    "tests/unit/tauri/test_frozen_plugin_archive.py": (
        "test_desktop_publication_rejects_application_payloads",
    ),
    "tests/unit/tauri/test_bundled_plugin_packaging.py": (
        "test_main_release_staging_excludes_apps_from_explicit_roots",
    ),
    "tests/unit/verify/test_unit_sharding.py": (
        "test_unit_shards_execute_every_case_once_and_propagate_failures",
        "test_unit_shards_reject_invalid_partition",
        "test_windows_matrix_runs_all_four_unit_shards_and_app_contracts_once",
    ),
    "tests/unit/plugins/test_official_channel_bundle.py": {
        "test_official_bundle_keeps_current_closed_host_identity",
        "test_native_imessage_platform_admission",
    },
    "tests/unit/app/test_expert_repair.py": (
        "test_repair_retains_instance_files_policy_and_recovers_committed_switch",
        "test_repair_failure_or_race_never_replaces_current_environment",
        "test_legacy_identity_requires_matching_venv_creation_metadata",
        "test_inactive_repair_guard_blocks_startup_and_releases_after_error",
        "test_repair_cancellation_keeps_guard_until_atomic_commit_finishes",
    ),
    "tests/unit/app/test_expert_publication.py": (
        "test_signed_publication_preflight_idempotence_conflicts_and_readback",
        "test_multi_platform_index_binds_identity_and_rejects_tampering",
        "test_template_import_preserves_packages_and_contributions",
        "test_recipe_installs_only_hash_locked_native_wheels",
        "test_awsome_workflows_isolate_signing_and_preserve_published_catalog",
    ),
    "tests/unit/app/test_expert_packages.py": (
        "test_expert_startup_is_awaited_and_retried_without_reinstall",
        "test_expert_command_stops_running_process_on_cancel_marker",
        "test_expert_channel_trust_follows_deployment_mode",
        "test_expert_shutdown_bounds_wait_for_inflight_commit",
        "test_installed_expert_runs_through_host_drivers_and_checks_prerequisites",
        "test_same_version_changed_content_is_rejected",
        "test_nested_wheel_private_files_block_signing",
        "test_undeclared_mcp_tools_block_signing",
        "test_deleted_expert_reinstalls_preserving_customization_and_tool_scope",
        "test_signature_and_tampered_archive_never_register_an_expert",
        "test_failed_method_check_blocks_publication",
        "test_missing_offline_dependency_is_rejected_without_network",
    ),
    "tests/unit/tauri/test_windows_legacy_installation.py": {
        "test_setup_discovers_quoted_legacy_nsis_locations",
        "test_setup_ignores_removed_and_invalid_install_records",
        "test_powershell_discovery_accepts_ugsci_names_and_skips_stale_records",
        "test_update_recovery_accepts_quoted_legacy_snapshot_without_rewriting_it",
    },
    "tests/unit/tauri/test_macos_dmg.py": {
        "test_dmg_rejects_truncated_and_out_of_bounds_images",
        "test_dmg_settings_keep_live_icons_and_retina_instruction_artwork",
        "test_dmg_payload_comparison_detects_missing_changed_and_empty_paths",
        "test_dmg_is_published_and_selected_after_updater_metadata",
        "test_dmg_artifact_gate_preserves_zip_callers_and_checks_dmg_bytes",
        "test_dmg_metadata_generates_the_public_installer_download",
        "test_dmg_accepts_existing_tauri_notary_key_locations",
        "test_dmg_release_checks_use_the_release_infrastructure_checkout",
    },
    "tests/unit/tauri/test_macos_dmg_native.py": {
        "test_real_dmg_preserves_signed_payload_layout_and_drag_copy",
    },
    "tests/unit/tauri/test_desktop_icons.py": {
        "test_actual_desktop_icon_inventory_and_pixel_content",
        "test_small_representations_keep_two_high_contrast_eye_cutouts",
        "test_each_size_is_rendered_directly_from_the_approved_vector",
        "test_missing_dpi_frame_is_rejected_even_when_copies_agree",
        "test_macos_bundle_uses_declared_retina_icon_and_rejects_stale_pixels",
        "test_compiled_windows_executable_embeds_every_approved_icon_frame",
        "test_native_icons_remain_part_of_host_identity_and_packaging_gates",
    },
    "tests/unit/tauri/test_desktop_sqlite_paths.py": {
        "test_desktop_history_recall_and_snapshots_preserve_native_paths",
        "test_desktop_dependency_executor_accepts_native_path_aliases",
    },
    "tests/unit/app/test_console_static_security.py": {
        "test_console_static_symlinks_stay_within_build",
        "test_console_brand_assets_revalidate_after_upgrade",
    },
    "tests/unit/plugins/test_dependency_source_sync.py": {
        "test_reviewed_manifest_protects_backup_and_recovery",
        "test_source_backup_and_restore_flush_exact_bytes_and_modes",
        "test_source_sync_failure_preserves_original_read_only_mode",
    },
    "tests/unit/tauri/test_windows_installer_io.py": {
        "test_deferred_installer_preserves_cli_path_preference",
        "test_compiled_copy_reports_real_bytes_and_preserves_file_metadata",
        "test_parallel_verification_reports_monotonic_checked_files",
        "test_installer_replaces_legacy_shortcut_icons_on_upgrade",
        "test_installer_compiled_verification_counts_payload_and_rechecks_changes",
        "test_installer_compiled_verification_rejects_unsafe_or_incomplete_package",
        "test_installer_compiled_copy_and_size_preserve_deep_and_empty_trees",
        "test_installer_compiled_io_refuses_package_and_destination_junctions",
        "test_installer_embeds_and_executes_compiled_helper_with_windows_powershell",
        "test_installer_streams_child_log_before_exit_and_preserves_failure_status",
        "test_installer_compiled_copy_accepts_redirected_ancestors_but_not_overlap",
        "test_installer_compiled_preserves_user_root_junction_without_link_escape",
        "test_installer_compiled_copy_rejects_dangling_destination_root_junction",
    },
    "tests/unit/tauri/test_windows_setup_progress.py": {
        "test_setup_streams_stages_and_failure_log_before_process_exit",
        "test_setup_passes_uninstall_directory_and_legacy_transaction_arguments",
    },
    "tests/unit/tauri/test_windows_setup_ui.py": {
        "test_chinese_setup_renders_all_steps_and_measured_progress",
        "test_single_file_setup_extracts_the_checked_standard_payload",
        "test_publisher_verification_rejects_unsigned_windows_setup",
        "test_silent_uninstall_bootstrap_forwards_its_own_unicode_directory",
    },
    "tests/unit/tauri/test_windows_webview_install.py": {
        "test_webview_existing_runtime_skips_copy_launch_download_and_clears_marker",
        "test_webview_offline_success_uses_one_copy_and_never_downloads",
        "test_webview_offline_failure_attempts_only_one_online_fallback",
        "test_webview_shared_timeout_prevents_retry_and_rechecks_registration",
        "test_webview_registration_polling_uses_remaining_shared_budget",
        "test_webview_rejects_invalid_microsoft_signature_before_launch",
        "test_webview_failure_is_visible_and_preserves_missing_marker",
        "test_webview_download_and_signature_share_budget_without_extra_attempts",
        "test_webview_real_budget_clock_decreases_and_expiry_clamps_to_zero",
        "test_webview_real_download_cancels_slow_body_without_launching_installer",
        "test_fresh_install_without_existing_data_does_not_enter_backup_phase",
    },
    "tests/unit/tauri/test_desktop_scientific_pruning.py": {
        "test_scientific_pruning_only_removes_audited_test_trees",
        "test_scientific_pruning_changes_component_identity",
        "test_scientific_pruning_rejects_paths_outside_staging",
        "test_pruned_real_scientific_packages_keep_offline_operations",
    },
    "tests/unit/tauri/test_stage_python_runtime.py": {
        "test_prunes_python_native_symbols_but_keeps_runtime_and_build_support",
        "test_cached_python_runtime_is_pruned_without_download",
        "test_pruned_python_runtime_gets_new_component_identity",
    },
    "tests/unit/tauri/test_plugin_payload_completeness.py": {
        "test_desktop_plugins_reuse_complete_payloads_in_real_signed_zips",
        "test_signed_component_gate_rejects_missing_declared_payload",
        "test_desktop_plugin_reuse_rejects_foreign_or_incomplete_sources",
        "test_desktop_archive_requires_manifest_declared_auxiliary_files",
        "test_data_context_vendoring_runs_script_and_restores_router",
        "test_component_workflow_reuses_complete_desktop_plugins",
        "test_desktop_builds_vendor_data_context_before_plugin_bundle",
    },
    "tests/unit/plugins/test_bundle_marker_scan.py": {
        "test_bundle_marker_checks_all_files_with_one_scan_per_directory",
        "test_bundle_marker_rejects_unsafe_or_malformed_files",
        "test_bundle_marker_resolves_directory_links_before_enumeration",
        "test_bundle_marker_retains_case_and_permission_fallback",
        "test_bundle_marker_does_not_merge_differently_cased_directories",
    },
    "tests/unit/plugins/test_plugin_startup_perf.py": {
        "test_startup_ranks_only_current_unloaded_plugin_candidates",
        "test_startup_metadata_probe_keeps_event_loop_responsive",
    },
    "tests/unit/tauri/test_windows_update_extraction.py": {
        "test_setup_failure_reaches_assistant_with_matching_process_log",
        "test_failed_update_preserves_history_and_cleans_only_its_extraction",
        "test_unavailable_recovery_material_blocks_setup_and_retains_transaction",
        "test_extractor_reuses_buffer_and_limits_progress_for_many_files",
        "test_updater_shortcut_repair_preserves_desktop_preference",
        "test_extractor_keeps_unsafe_path_rejection",
        "test_extractor_rejects_links_and_preserves_existing_files",
        "test_extractor_does_not_report_success_before_later_invalid_entry",
    },
    "tests/unit/tauri/test_entry.py": {
        "test_first_run_failure_reports_stage_without_leaking_config",
        "test_main_supports_frozen_entry_without_package_context",
    },
    "tests/unit/tauri/test_desktop_optional_ml.py": {
        "test_inference_is_optional_and_full_retains_it",
        "test_desktop_startup_defers_unused_provider_sdks",
        "test_real_core_and_ugsci_behaviors_without_inference_imports",
    },
    "tests/unit/tauri/test_desktop_python_cache.py": {
        "test_real_import_cache_keeps_delta_baseline_valid",
        "test_desktop_factories_pin_cache_after_extension_environment",
        "test_cli_python_descendants_cannot_write_into_components",
    },
    "tests/unit/tauri/test_component_compression.py": {
        "test_component_archives_use_best_deflate_and_are_deterministic",
        "test_best_deflate_archives_pass_signed_runtime_installation",
    },
    "tests/unit/tauri/test_windows_portable_installer_contract.py": {
        "test_desktop_product_name_and_legacy_update_identity",
        "test_shortcut_rename_follows_health_and_preserves_rollback",
        "test_portable_manifest_and_zip_preserve_unicode_paths",
        "test_cli_launcher_uses_python_module_entry_point",
        "test_installer_verifies_in_elevated_process_before_any_mutation",
        "test_installer_parallel_user_backup_keeps_complete_copy_and_failure_gate",
    },
    "tests/unit/tauri/test_desktop_dependency_lock.py": {
        "test_desktop_lock_satisfies_every_selected_direct_dependency",
    },
    "tests/unit/tauri/test_pyinstaller_spec.py": {
        "test_desktop_spec_reaches_analysis_without_vendor_sdks",
    },
    "tests/unit/tauri/test_layered_channel_build.py": {
        "test_desktop_channel_sdk_offline_online_cache_and_upgrade",
        "test_desktop_channel_sdk_native_resources_stay_on_disk",
        "test_windows_standard_setup_requires_verified_offline_sdk",
        "test_channel_runtime_excludes_bundled_plugins_with_record_integrity",
        "test_channel_runtime_checks_unsafe_bundled_member_before_filtering",
        "test_layered_channel_wheels_resolve_real_offline_dependency_closure",
        "test_layered_channel_missing_dependency_stops_build",
        "test_desktop_build_wires_independent_layered_channel_pool",
    },
    "tests/unit/tauri/test_desktop_layer_layout.py": {
        "test_runtime_manifest_accepts_equivalent_windows_path_spellings",
        "test_assemble_moves_stable_resources_into_versioned_boundaries",
        "test_backend_plugin_staging_rejects_incomplete_canonical_payload",
        "test_python_layers_real_installs_stay_stable_after_import_validation",
    },
    "tests/unit/pack/test_measure_desktop_footprint.py": {
        "test_real_startup_rss_and_owned_tree_cleanup",
        "test_failed_launch_writes_report_and_reaps_descendants",
        "test_preexisting_listener_is_not_used_or_terminated",
    },
    "tests/unit/app/test_plugin_startup_order.py": {
        "test_registry_and_runtime_readiness_are_distinct",
        "test_bundled_candidates_are_health_checked_before_agent_startup",
    },
    "tests/unit/app/routers/test_healthz.py": {
        "test_core_startup_failure_is_terminal_without_private_diagnostics",
        "test_optional_plugin_failure_does_not_fail_core_readiness",
        "test_startup_receipt_is_atomic_per_launch_and_contains_only_outcome",
    },
    "tests/unit/plugins/test_bundled_startup_safety.py": {
        "test_checkout_sync_installs_only_core_bundles",
        "test_disabled_candidate_drains_retained_ledger_before_commit",
        "test_startup_recovery_waits_for_real_lifecycle_teardown",
        "test_disabled_startup_candidate_commits_without_importing_code",
        "test_healthy_candidate_cleanup_failure_never_rolls_back_live_code",
        "test_invalid_manifest_recovery_drains_orphan_ledger_before_restore",
        "test_disabled_descriptor_channel_commits_without_starting_worker",
        "test_disabled_candidate_invalid_entry_restores_without_import",
    },
    "tests/unit/plugins/test_plugin_update_transactions.py": {
        "test_market_replace_preserves_user_data_without_defer_flag",
        "test_replace_ack_error_preserves_committed_success",
        "test_replace_older_deferred_request_preserves_newer_queue",
        "test_backup_retention_is_scoped_to_exact_plugin",
        "test_market_background_update_uses_catalog_version_and_digest",
        "test_catalog_auto_update_installs_only_highest_compatible_entry",
        "test_replace_legacy_azure_bot_preserves_disabled_config",
        "test_replace_disabled_plugin_commits_without_activation",
        "test_replace_disabled_plugin_rejects_incompatible_candidate",
        "test_failed_replace_cannot_reinstall_over_concurrent_success",
        "test_concurrent_replacements_back_up_committed_predecessor",
        "test_replace_preserves_structured_dependency_confirmation",
        "test_replace_reports_post_commit_cleanup_restart",
        "test_stale_concurrent_update_does_not_downgrade_newer_version",
        "test_signed_plugin_hot_update_preserves_data_and_enable_intent",
        "test_signed_restart_update_downloads_then_activates_offline",
        "test_failed_signed_hot_update_keeps_old_runtime_and_data",
        "test_automatic_updates_only_touch_installed_plugins",
        "test_downloaded_ordinary_update_activates_offline_after_restart",
        "test_background_update_loop_retries_and_drains_on_shutdown",
        "test_automatic_hot_update_keeps_market_provenance",
        "test_downloaded_update_ack_preserves_newer_queue_generation",
        "test_background_shared_dependencies_wait_for_existing_confirmation",
        "test_signed_plugin_hot_update_ignores_unrelated_runtime_updates",
    },
    "tests/unit/plugins/test_manifest_dependencies.py": {
        "test_desktop_install_reuses_host_xml_with_a_separate_installer_runtime",
    },
    "tests/unit/plugins/test_loader_dep_probing.py": {
        "test_bundled_guard_uses_the_consumers_observed_version",
    },
    "tests/unit/plugins/test_plugin_process.py": {
        "test_offline_upgrade_preflight_observes_site_under_maintenance",
        "test_dependency_resolution_reuses_consumer_bundled_provider",
        "test_dependency_preparation_rejects_protected_environment",
    },
    "tests/unit/channels/test_channel_host.py": {
        "test_legacy_python_channel_migration_preserves_lifecycle",
        "test_bundled_channel_replace_checks_identity_version_and_enabled_intent",
        "test_channel_backend_migration_rejects_unsupported_changes",
    },
    "tests/unit/plugins/test_pawapp_listing.py": {
        "test_app_listing_merges_failed_disabled_pending_and_active",
        "test_app_listing_excludes_backups_removed_and_malformed_manifests",
    },
    "tests/unit/pawapp/test_app_contract.py": {
        "test_managed_service_recovers_after_process_exit",
        "test_managed_service_is_not_ready_until_health_succeeds",
    },
    "tests/unit/plugins/test_plugin_config_update.py": {
        "test_failed_startup_preserves_explicit_enable_intent",
    },
    "tests/unit/app/routers/test_plugins_router.py": {
        "test_replace_installed_plugin_full_isolated_lifecycle",
        "test_replace_bundled_plugin_rejects_untrusted_or_mismatched_source",
    },
    "tests/unit/tauri/test_desktop_workflows.py": {
        "test_windows_build_creates_portable_package_once_and_keeps_signing",
        "test_windows_failure_logs_include_shared_backend_diagnostics",
        "test_desktop_update_commands_are_allowed_by_main_window_acl",
        "test_artifact_selection_retains_fork_brand_and_newest_id",
        "test_fork_beta_promotion_retains_checked_desktop_manifest",
        "test_download_base_artifacts_verifies_only_unreplaced_platforms",
    },
    "tests/unit/tauri/test_backend_guard.py": {
        "test_runtime_lock_rejects_a_second_owner",
        "test_runtime_lock_is_released_after_process_death",
        "test_runtime_discovery_binds_component_host_identity",
    },
    "tests/unit/tauri/test_component_service.py": {
        "test_explicit_off_disables_component_updates",
        "test_replaced_and_legacy_pending_pins_are_released",
        "test_startup_ack_preserves_requests_queued_during_install",
        "test_startup_consumer_lock_does_not_block_queue_admission",
        "test_pending_queue_serializes_independent_process_writers",
        "test_runtime_cleanup_is_once_per_boot_and_retries_next_boot",
    },
    "tests/unit/tauri/test_component_updater.py": {
        "test_directory_candidate_snapshot_is_isolated",
    },
    "tests/unit/verify/test_prepare_core_release.py": {
        "test_core_release_resumes_from_the_origin_repository",
    },
    "tests/unit/verify/test_release_workflow_safety.py": {
        "test_desktop_loader_accepts_bundled_prelude_and_real_blob_import",
        "test_desktop_loader_rejects_early_network_or_missing_blob_import",
        "test_desktop_snapshot_checks_both_version_sources",
        "test_core_promotion_rolls_back_after_write_on_exit",
        "test_sdk_upload_reuses_identical_bytes_and_rejects_conflicts",
        "test_flowforge_requires_manual_dispatch_and_verified_candidate",
        "test_standalone_dispatch_checks_signed_component_versions",
        "test_component_readback_checks_each_same_named_delta",
        "test_standalone_two_platform_promotion_recovers_uncertain_second_write",
        "test_channel_catalog_writer_uses_the_shared_production_lock_and_bucket",
        "test_selected_market_publication_checks_actual_archives",
        "test_selected_image_tool_produces_one_compatible_market_zip",
        "test_manual_channel_release_packs_exact_requested_driver",
        "test_core_latest_monotonic_check_runs_before_promotion",
        "test_stale_draft_preflight_fails_closed_before_finalize",
        "test_channel_catalog_readback_failure_restores_indexes",
        "test_independent_catalog_publish_uses_selected_bucket",
        "test_standalone_host_verification_precedes_oss_upload",
        "test_clean_release_and_frontend_checks_build_openui_runtime",
        "test_reusable_plugin_build_matches_release_artifact_scope",
        "test_plugin_pack_jobs_install_channel_contract_dependencies",
        "test_resumed_wheel_validates_contracts_and_stages_tested_openui",
        "test_plugin_publish_jobs_upload_indexed_azure_and_hub_artifacts",
        "test_plugin_upload_conflict_blocks_every_new_object",
        "test_plugin_preflight_reads_actual_objects_without_uploading",
        "test_release_expensive_jobs_require_immutable_plugin_preflight",
        "test_console_checkout_preserves_formatter_line_endings",
        "test_plugin_upload_rejects_incomplete_local_artifacts",
        "test_plugin_upload_transport_failures_do_not_pass",
        "test_application_releases_prepare_versions_without_force_overwrites",
        "test_application_version_preparation_commits_and_repacks_real_artifact",
        "test_backend_units_install_only_the_locked_native_icon_renderer",
        "test_core_artifact_reuse_only_allows_exact_extension_tooling_paths",
        "test_core_release_allocates_monotonic_independent_versions",
        "test_desktop_packaging_helpers_install_icon_dependencies",
        "test_every_application_has_an_independent_release_entry",
        "test_full_unit_gate_builds_actual_computer_use_version_bundle",
        "test_independent_release_versions_advance_only_changed_payloads",
        "test_main_plugin_publisher_rejects_actual_application_archives",
        "test_main_release_workflows_exclude_every_application",
        "test_optional_frontend_locks_use_public_registry_without_entering_core",
        "test_replaced_platforms_are_excluded_from_base_downloads",
        "test_resumed_artifacts_must_match_release_commit_and_metadata",
        "test_standalone_desktop_artifact_source_attests_every_product_path",
        "test_release_draft_cleanup_executes_only_exact_desktop_deletes",
        "test_release_job_conditions_handle_resume_and_skipped_uploads",
        "test_release_reuse_executes_product_and_rename_guards",
        "test_renewal_tracks_one_issue_until_both_targets_verify",
    },
    "tests/unit/tauri/test_stage_officecli.py": {
        "test_reviewed_pin_does_not_query_latest",
        "test_matching_marker_cannot_bypass_cached_binary_validation",
        "test_failed_upgrade_preserves_existing_engine_and_marker",
        "test_binary_verification_disables_engine_self_updates",
        "test_binary_verification_rejects_mutation_during_probe",
    },
    "tests/unit/tauri/test_incremental_update_regressions.py": {
        "test_chat_patch_preserves_host_but_bootstrap_dependency_changes_it",
        "test_core_promotion_requires_the_component_baseline_it_was_built_with",
    },
    "tests/unit/tauri/test_stage_desktop_components.py": {
        "test_standalone_backend_updates_published_python_and_preserves_launcher",
    },
    "tests/unit/tauri/test_update_release_contract.py": {
        "test_publication_gate_verifies_full_fallback_and_all_deltas",
        "test_builds_and_verifies_signed_deltas_in_deep_release_tree",
        "test_partial_component_release_cannot_be_published_as_desktop",
        "test_publication_gate_blocks_broken_but_present_artifacts",
        "test_current_updater_preserves_data_across_future_release_routes",
        "test_update_release_gates_cannot_be_bypassed_by_publication",
        "test_publication_gate_rejects_apps_in_signed_update_payloads",
    },
    "tests/unit/tauri/test_installed_component_upgrade.py": (
        "test_installed_client_preserves_user_import_and_rejects_tampered_update",
    ),
    "tests/unit/tauri/test_component_release.py": {
        "test_core_rebases_metadata_on_live_history",
        "test_standalone_release_preserves_signed_baseline_and_rejects_identity_conflicts",
        "test_standalone_requires_matching_signed_host",
        "test_core_release_preserves_previously_signed_optional_apps_and_rejects_plugin_regression",
        "test_desktop_fingerprint_uses_input_list_from_published_tag",
        "test_builds_ten_direct_deltas_and_binds_signed_history",
        "test_history_preparation_reuses_identical_selected_components",
    },
    "tests/unit/tauri/test_component_client.py": {
        "test_direct_download_requires_an_artifact_origin",
        "test_signed_manifest_pointer_prevents_json_signature_mismatch",
        "test_malformed_pointer_does_not_fall_back_to_legacy",
    },
    "tests/unit/tauri/test_ugsci_release_data.py": {
        "test_release_staging_and_market_zip_exclude_local_visualization_data",
        "test_python_wheel_and_sdist_exclude_visualization_test_data",
        "test_docker_carries_console_brand_and_offline_mcp_assets",
        "test_signed_component_gate_rejects_visualization_test_payload",
        "test_packaged_visualization_imports_user_data_without_shipped_examples",
        "test_updates_preserve_user_imports_without_shipping_visualization_data",
        "test_runtime_bundle_install_excludes_samples_and_keeps_user_imports",
        "test_runtime_bundle_retries_windows_sharing_and_preserves_user_data",
        "test_runtime_hash_matches_legacy_without_entering_excluded_trees",
        "test_runtime_copy_uses_manifest_identity_and_ignores_pack_exclude",
        "test_python_distributions_reject_embedded_application_payloads",
    },
    "tests/unit/tauri/test_storage_capacity_publication.py": {
        "test_manifest_rejects_hosts_without_scoped_app_sdk",
        "test_actual_app_archive_rejects_private_extra_files_and_modified_bytes",
        "test_promotion_restores_prior_objects_on_partial_write_failure",
        "test_signed_application_release_preserves_other_components_and_host_policy",
    },
    "tests/unit/harnesses/test_harness_dependency_profiles.py": {
        "test_desktop_profile_excludes_vendor_runtimes_and_keeps_scientific_tools",
        "test_core_profiles_keep_vendor_sdks_in_optional_harnesses",
        "test_harness_workflow_verifies_isolated_vendors_on_fork_branch",
    },
    "tests/unit/plugins/test_install_lock.py": {
        "test_long_scoped_reader_blocks_maintenance_until_process_exit",
    },
    "tests/unit/channels/test_isolated_channel_checkpoint.py": (
        "test_checkpoint_retries_transient_windows_replace_error",
    ),
    "tests/unit/test_installation_origin.py": (
        "test_failed_origin_write_cannot_label_new_bytes_as_market",
        "test_plugin_install_restart_upgrade_and_local_replacement",
    ),
    "tests/unit/verify/test_app_market_catalog_recovery.py": (
        "test_market_application_archive_and_scoped_catalog",
    ),
    "tests/unit/verify/test_installed_desktop_upgrade.py": (
        "test_public_channel_requires_exact_signed_target",
        "test_rejects_incomplete_installed_upgrade",
        "test_windows_cached_candidate_preserves_signature_and_existing_cache",
    ),
}


def verify_inventory() -> None:
    for name in SUITES:
        path = ROOT / name
        if not path.is_file():
            raise ValueError(
                f"required update regression suite missing: {name}",
            )
        cases = {
            node.name: node
            for node in ast.walk(
                ast.parse(path.read_text(encoding="utf-8-sig")),
            )
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))
        }
        for case in REQUIRED_CASES.get(name, ()):
            if case not in cases:
                raise ValueError(
                    f"required update regression case missing: {case}",
                )
            if any(
                ".skip" in ast.unparse(decorator)
                or ".xfail" in ast.unparse(decorator)
                for decorator in cases[case].decorator_list
            ):
                raise ValueError(
                    f"required update regression cannot be skipped: {case}",
                )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--check",
        action="store_true",
        help="check inventory before the existing full pytest run",
    )
    args = parser.parse_args()
    verify_inventory()
    print(
        f"Update regression inventory verified: {len(SUITES)} suites.",
        flush=True,
    )
    if args.check:
        return 0
    return subprocess.call(
        [
            sys.executable,
            "-m",
            "pytest",
            *SUITES,
            "-q",
            "-p",
            "no:cacheprovider",
        ],
        cwd=ROOT,
    )


if __name__ == "__main__":
    raise SystemExit(main())
