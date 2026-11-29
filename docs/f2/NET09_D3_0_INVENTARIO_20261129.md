# D3.0 — inventarios Git completos

Comparaciones de árboles por SHA, generadas con `git diff --name-status --no-renames`, sin límite de 300 archivos. A=añadido en destino, M=modificado, D=ausente en destino; no se infieren renombres. Categorías heurísticas de ruta y prioridad exclusiva, **no son un dictamen funcional**; los archivos compartidos pueden servir a varios frentes. Las diferencias directas no son un ensayo de merge. Ver [análisis D3.0](NET09_D3_0_PREFLIGHT_20261129.md).

## development → NET-09: 669 rutas

`c1076d0c375d8109170eaacef6d9cd8adbce23f0` → `912a1a33f3093d9519d8604487a06fc5cb768fff`

### Implementación NET-09 candidata (8)

```text
A	src/features/warehouseT2/P07T1ReadPanel.tsx
A	src/features/warehouseT2/intF037MinimalRoute.ts
A	src/features/warehouseT2/intF037MinimalRpcTransport.ts
A	src/t1ReadLocal/Net09ReadCandidate.tsx
A	src/t1ReadLocal/main.tsx
A	src/t1ReadLocal/panel.tsx
A	src/t1ReadLocal/style.css
A	t1-read-local.html
```

### NET-08 / standalone (revisar) (13)

```text
A	.github/workflows/f2-r7-standalone-qa-checks.yml
A	docs/f2/F2_R7_NETLIFY_STANDALONE_QA_20261124.md
A	docs/f2/F2_T2_CONSOLIDACION_STANDALONE_20261125.md
A	docs/f2/evidencia-net08-qa/01-rutas.png
A	docs/f2/evidencia-net08-qa/02-compra.png
A	docs/f2/evidencia-net08-qa/03-hmi.png
A	scripts/qa/standalone-virtual-loader.mjs
A	src/features/warehouseT2/WarehouseT2StandaloneMounted.qa.mjs
A	src/features/warehouseT2/WarehouseT2StandalonePreview.tsx
A	src/features/warehouseT2/WarehouseT2StandaloneSources.tsx
A	src/features/warehouseT2/warehouseT2StandaloneQaContext.ts
A	src/qaDemo/WarehouseT2StandaloneQaApp.tsx
A	vite.qa.config.ts
```

### Migraciones y persistencia (15)

```text
A	supabase/migrations/20261120234559_t2_private_permissions_foundation_db02m.sql
A	supabase/migrations/20261120234927_t2_p06_private_commands_inheritance_revocation_db02n.sql
A	supabase/migrations/20261124181213_db02n_g1_forward_reconciliation.sql
A	supabase/migrations/20261124181241_t2_int04_a1_schema_only.sql
A	supabase/migrations/20261125163601_persist06_cloud_qa_schema_only.sql
A	supabase/migrations/20261125164740_persist06_cloud_read_roles.sql
A	supabase/migrations/20261125170605_persist06_cloud_auth_bridge.sql
A	supabase/migrations/20261125172327_persist06_cloud_write_core.sql
A	supabase/migrations/20261125172341_persist06_cloud_write_gate.sql
A	supabase/migrations/20261125175650_persist06_cloud_r7_capabilities.sql
A	supabase/migrations/20261125192240_persist06_cloud_evidence.sql
A	supabase/migrations/20261125225754_persist07_closed_rpc_install.sql
A	supabase/migrations/20261128181532_persist07_sales_order_replica.sql
A	supabase/migrations/20261128190329_persist07_worker_control.sql
A	supabase/migrations/20261128194132_net09_ro_f3d_candidate.sql
```

### Data / PERSIST-07 (40)

```text
A	.github/workflows/persist07-sales-order-replica.yml
A	.github/workflows/persist07-sharepoint-delta.yml
A	docs/f2/PERSIST07_SALIDA_PRODUCTIVA_T2.md
A	docs/persist07/PERSIST07_CLOSED_INSTALL_ROLLBACK_REVIEW.sql
A	docs/persist07/PERSIST07_CONTEXT_CATALOG_DISPOSABLE.sql
A	docs/persist07/PERSIST07_CUTOVER_READINESS_PREFLIGHT.sql
A	docs/persist07/PERSIST07_GRAPH_DELTA_SPIKE.md
A	docs/persist07/PERSIST07_HOSTED_T2_PARITY_DISPOSABLE.sql
A	docs/persist07/PERSIST07_IDENTITY_PERMISSIONS_DISPOSABLE.sql
A	docs/persist07/PERSIST07_INTEGRATED_ACCEPTANCE.md
A	docs/persist07/PERSIST07_LOAD_CLASSIFICATION_PREFLIGHT.sql
A	docs/persist07/PERSIST07_OPENING_REFERENCE_PREFLIGHT.sql
A	docs/persist07/PERSIST07_OPERATIONAL_IDENTITY_DISPOSABLE.sql
A	docs/persist07/PERSIST07_PRODUCTIVE_DATA_ONBOARDING.md
A	docs/persist07/PERSIST07_RPC_TRANSPORT_DISPOSABLE.sql
A	docs/persist07/PERSIST07_SALES_ORDER_REPLICATION_CONTRACT.md
A	docs/persist07/PERSIST07_SALES_ORDER_REPLICA_DISPOSABLE.sql
A	docs/persist07/PERSIST07_SALES_ORDER_REPLICA_MODEL.md
A	docs/persist07/PERSIST07_SOURCE_MAP_AND_LOAD_CLASSIFICATION.md
A	docs/persist07/PERSIST07_T1_SOURCE_PREFLIGHT.sql
A	scripts/qa/packPersist07ClosedInstall.mjs
A	scripts/qa/persist07ClosedCatalogFingerprint.sql
A	scripts/qa/persist07ConnectedReadAllModules.qa.tsx
A	scripts/qa/persist07ConnectedReadUi.qa.tsx
A	scripts/qa/persist07FrontendRpc.qa.ts
A	scripts/qa/persist07IdentityPermissions.qa.mjs
A	scripts/qa/persist07OpeningManifest.mjs
A	scripts/qa/persist07OpeningManifest.qa.mjs
A	scripts/qa/persist07OperationalIdentity.qa.mjs
A	scripts/qa/persist07PostgrestHttp.qa.mjs
A	scripts/qa/persist07RpcTransport.qa.mjs
A	scripts/qa/persist07SalesOrderReplica.qa.mjs
A	scripts/qa/persist07SalesOrderReplication.qa.ts
A	scripts/qa/persist07SharePointGraphDelta.qa.ts
A	scripts/qa/validatePersist07Opening.mjs
A	src/features/warehouseT2/persist07AccessPolicy.ts
A	src/features/warehouseT2/persist07AuthenticatedBinding.ts
A	src/features/warehouseT2/persist07ContextCatalog.ts
A	src/features/warehouseT2/persist07OperationalBinding.ts
A	src/features/warehouseT2/persist07RpcTransport.ts
```

### Infraestructura y dependencias (12)

```text
M	.env.example
A	netlify.toml
M	package-lock.json
M	package.json
M	supabase/config.toml
M	tsconfig.json
M	vite.config.ts
A	vite.hardware.config.ts
A	vite.persistence-cloud.config.ts
A	vite.persistence.config.ts
A	vite.sharepoint.config.ts
A	vite.t1-local.config.ts
```

### Herramientas operativas (5)

```text
A	docs/f2/net09-ro/F5C_BUILD_LOCAL.ps1
A	docs/f2/net09-ro/F5C_CONCESION_OPERADOR.ps1
A	docs/f2/net09-ro/F5C_PREPARAR_DRAFT.ps1
A	scripts/ops/net09F5cProfile.mjs
A	scripts/ops/net09F5cScan.mjs
```

### Pruebas y CI (234)

```text
A	.github/workflows/db02n-g4-disposable-postgres.yml
A	.github/workflows/f2-t2-a1-integration-schema-ci.yml
A	.github/workflows/f2-t2-a2-rbac-disposable.yml
A	.github/workflows/f2-t2-controlled-activation-gates.yml
A	.github/workflows/f2-t2-int02-domain-contract.yml
A	.github/workflows/f2-t2-int03-inventory-contract.yml
A	.github/workflows/f2-t2-int04-disposable-postgres.yml
A	.github/workflows/f2-t2-int04b-dependency-gates.yml
A	.github/workflows/f2-t2-operational-foundation-readonly.yml
A	.github/workflows/f2-t2-persist06-disposable.yml
A	.github/workflows/f2-t2-persistence-foundation.yml
A	.github/workflows/f2-t2-security-lock-refresh.yml
A	.github/workflows/f2-t2-security-qa.yml
A	.github/workflows/hw01-hardware-qa.yml
A	.github/workflows/net09-f3c-cadena-pg17.yml
A	.github/workflows/net09-f3c2-supabase.yml
A	.github/workflows/net09-f3c3-mileage.yml
A	.github/workflows/net09-f3c3e-inventory.yml
A	.github/workflows/net09-f3c3e-r2-pg17.yml
A	.github/workflows/net09-f3c4-history.yml
A	.github/workflows/net09-f3c4-preflight-gate.yml
A	.github/workflows/net09-f3d-pg17.yml
A	.github/workflows/net09-f5a-frontend.yml
A	.github/workflows/net09-ro-disposable-pg17.yml
A	docs/f2/net09-ro/ejecutar_f3c3_fixture.ps1
A	docs/f2/net09-ro/ejecutar_f3c3_t2_fixture.ps1
A	docs/f2/net09-ro/f3c3_file_assets_fixture.sql
A	docs/f2/net09-ro/f3c3_t2_fixture.sql
A	docs/f2/net09-ro/fixture_f3a.sql
A	docs/f2/net09-ro/fixture_local.sql
A	scripts/qa/build-status.mjs
A	scripts/qa/build-status.qa.mjs
A	scripts/qa/db02nG4Bootstrap.local.sql
A	scripts/qa/db02nG4RealCascade.local.sql
A	scripts/qa/dispatch-b3b-browser-steps.mjs
A	scripts/qa/dispatch-touch-browser.qa.mjs
A	scripts/qa/f2T2OperationalReadiness.readonly.sql
A	scripts/qa/hmi-focus-browser.qa.mjs
A	scripts/qa/int-f03-5-browser.qa.mjs
A	scripts/qa/int-f03-5c2-browser.qa.mjs
A	scripts/qa/int-f03-5c5a-browser.mjs
A	scripts/qa/int-f03-5c5a-empty-env/README.md
A	scripts/qa/int-f03-5c5a-vite.config.ts
A	scripts/qa/int-f03-5c6-browser.qa.mjs
A	scripts/qa/int04A2Rbac.disposable.sql
A	scripts/qa/int04Bootstrap.disposable.sql
A	scripts/qa/int04ConcurrentA.disposable.sql
A	scripts/qa/int04ConcurrentB.disposable.sql
A	scripts/qa/int04ConcurrentFixture.disposable.sql
A	scripts/qa/int04ConcurrentRace.disposable.sh
A	scripts/qa/int04ReferenceDb02M.disposable.sql
A	scripts/qa/int04ReferenceDb02N.disposable.sql
A	scripts/qa/int04TransactionalCommands.disposable.sql
A	scripts/qa/int04bReadOnlyRemoteGates.sql
A	scripts/qa/net09-f4-browser.qa.mjs
A	scripts/qa/net09-f4-vite.config.ts
A	scripts/qa/net09-f5a-vite.config.ts
A	scripts/qa/net09F3c3eEdge.cjs
A	scripts/qa/net09F3c3eInventory.qa.mjs
A	scripts/qa/net09F3c3eP06.ts
A	scripts/qa/net09F3c3eP06Fixture.cjs
A	scripts/qa/net09F3c3ePilot.cjs
A	scripts/qa/net09F3cInventoryHandler.qa.ts
A	scripts/qa/net09F3dDifferential.qa.mjs
A	scripts/qa/net09F3dEdgeOffline.qa.cjs
A	scripts/qa/net09F3dServices.qa.mjs
A	scripts/qa/net09F5aBrowser.qa.mjs
A	scripts/qa/net09F5aBundleCheck.mjs
A	scripts/qa/net09F5aIndividual.qa.mjs
A	scripts/qa/net09F5aInstallCut.mjs
A	scripts/qa/net09F5cProfileOffline.qa.mjs
A	scripts/qa/net09MigrationHistory.qa.mjs
A	scripts/qa/net09MileageStorage.qa.mjs
A	scripts/qa/net09PreflightGate.qa.mjs
A	scripts/qa/net09R2Pg17.qa.cjs
A	scripts/qa/net09SanitizeHistory.mjs
A	scripts/qa/net09SupabaseServices.qa.mjs
A	scripts/qa/package-p06-netlify-ro.sh
A	scripts/qa/persist06-driver/cloud-mounted.qa.tsx
A	scripts/qa/persist06-driver/driver-tls.qa.mjs
A	scripts/qa/persist06-driver/package-lock.json
A	scripts/qa/persist06-driver/package.json
A	scripts/qa/persist06-driver/setup-tls.sh
A	scripts/qa/persist06-edge/bundle-ro.mjs
A	scripts/qa/persist06-edge/bundle-ro.sh
A	scripts/qa/persist06-edge/deno.json
A	scripts/qa/persist06-edge/pack.mjs
A	scripts/qa/persist06-edge/package/deno.json
A	scripts/qa/persist06-edge/package/deno.lock
A	scripts/qa/persist06-edge/package/index.hosted-off.ts
A	scripts/qa/persist06-edge/package/index.hosted-ro.ts
A	scripts/qa/persist06-edge/package/index.ts
A	scripts/qa/persist06-edge/remote-hard-off.ps1
A	scripts/qa/persist06-edge/remote-negative.sh
A	scripts/qa/persist06-edge/runtime.qa.ts
A	scripts/qa/persist06-edge/smoke-package.sh
A	scripts/qa/persist06CloudAuthBridge.qa.ts
A	scripts/qa/persist06CloudAuthBridgeSetup.disposable.sql
A	scripts/qa/persist06CloudAuthScope.qa.ts
A	scripts/qa/persist06CloudBrowserRead.qa.ts
A	scripts/qa/persist06CloudEvidence.qa.ts
A	scripts/qa/persist06CloudMetadataFingerprint.sql
A	scripts/qa/persist06CloudPreflight.sql
A	scripts/qa/persist06CloudReadRoles.qa.ts
A	scripts/qa/persist06CloudSchema.qa.sql
A	scripts/qa/persist06CloudSchemaPostflight.sql
A	scripts/qa/persist06CloudWriteAcl.qa.sql
A	scripts/qa/persist06CloudWriteDispatch.qa.ts
A	scripts/qa/persist06CloudWriteFixture.disposable.sql
A	scripts/qa/persist06CloudWriteGateway.qa.ts
A	scripts/qa/persist06CloudWriteReception.qa.ts
A	scripts/qa/persist06CloudWriteReparto.qa.ts
A	scripts/qa/persist06Evidence.qa.ts
A	scripts/qa/persist06EvidenceUI.qa.tsx
A	scripts/qa/persist06Fixture.disposable.sql
A	scripts/qa/persist06Frontend.qa.tsx
A	scripts/qa/persist06HostedAuth.qa.ts
A	scripts/qa/persist06HostedReadGateway.qa.ts
A	scripts/qa/persist06HostedSqlPort.qa.ts
A	scripts/qa/persist06HostedWriteTransport.qa.ts
A	scripts/qa/persist06Identity.qa.ts
A	scripts/qa/persist06LoopbackServer.ts
A	scripts/qa/persist06OperationsFrontend.qa.tsx
A	scripts/qa/persist06Postgres.qa.ts
A	scripts/qa/persist06Reception.qa.ts
A	scripts/qa/persist06Reparto.qa.ts
A	scripts/qa/persist06Security.qa.ts
A	scripts/qa/provisionQaViewer.qa.ts
A	scripts/qa/provisionQaViewer.ts
A	scripts/qa/r7-integrated-preview.mjs
A	scripts/qa/scan-p06-netlify-ro.mjs
A	scripts/qa/sharepoint-browser.qa.mjs
A	scripts/qa/sharepoint-metadata-check.mjs
A	scripts/qa/sharepoint-metadata-check.qa.mjs
A	scripts/qa/t2-a2-preflight.ts
A	scripts/qa/t2-a2-source-gate.mjs
A	scripts/qa/verify-compras-version-build.mjs
A	src/features/auth/qaViewerRole.qa.ts
A	src/features/driverRepartoT2/driverRepartoT2QaModel.qa.ts
A	src/features/routing/qaModeSecurity.qa.ts
A	src/features/warehouseT2/FakeScaleProvider.qa.ts
A	src/features/warehouseT2/IntF037MinimalPanel.qa.tsx
A	src/features/warehouseT2/P07T1ReadPanel.qa.tsx
A	src/features/warehouseT2/WarehouseT2BalanceMounted.qa.mjs
A	src/features/warehouseT2/WarehouseT2DemoSourcesMounted.qa.mjs
A	src/features/warehouseT2/WarehouseT2DispatchSheetTouchMounted.qa.mjs
A	src/features/warehouseT2/WarehouseT2MulticrateMounted.qa.mjs
A	src/features/warehouseT2/WarehouseT2NavigationReleaseMounted.qa.mjs
A	src/features/warehouseT2/WarehouseT2PartialDispatchMounted.qa.mjs
A	src/features/warehouseT2/WarehouseT2PurchaseT1Mounted.qa.mjs
A	src/features/warehouseT2/WarehouseT2PurchasesReleaseMounted.qa.mjs
A	src/features/warehouseT2/WarehouseT2QaMovementsView.qa.ts
A	src/features/warehouseT2/WarehouseT2QaPage.qa.ts
A	src/features/warehouseT2/WarehouseT2QaTraceabilityIntegration.qa.ts
A	src/features/warehouseT2/WarehouseT2QaTraceabilityView.qa.ts
A	src/features/warehouseT2/WarehouseT2R3DragMounted.qa.mjs
A	src/features/warehouseT2/WarehouseT2R3MulticrateMounted.qa.mjs
A	src/features/warehouseT2/WarehouseT2RealSourcesMounted.qa.mjs
A	src/features/warehouseT2/WarehouseT2ReweighingMounted.qa.mjs
A	src/features/warehouseT2/WarehouseT2SalesOrdersQaView.qa.ts
A	src/features/warehouseT2/WarehouseT2ScaleInjectionMounted.qa.mjs
A	src/features/warehouseT2/WarehouseT2SharedLedgerMounted.qa.mjs
A	src/features/warehouseT2/WarehouseT2ZonesDragMounted.qa.mjs
A	src/features/warehouseT2/intF035.qa.ts
A	src/features/warehouseT2/intF035RouteBrowser.qa.ts
A	src/features/warehouseT2/intF035T1Read.qa.ts
A	src/features/warehouseT2/intF037MinimalRoute.qa.ts
A	src/features/warehouseT2/intF037MinimalRpcTransport.qa.ts
A	src/features/warehouseT2/localTcpReadonlyScaleProvider.qa.ts
A	src/features/warehouseT2/operational/int04bSourceBindingGate.qa.ts
A	src/features/warehouseT2/operational/t2DispatchBinding.qa.ts
A	src/features/warehouseT2/operational/t2DispatchTransaction.qa.ts
A	src/features/warehouseT2/operational/t2DomainContract.qa.ts
A	src/features/warehouseT2/operational/t2InventoryContract.qa.ts
A	src/features/warehouseT2/operational/t2PermissionsBoundary.qa.ts
A	src/features/warehouseT2/operational/t2QaPersistence.qa.ts
A	src/features/warehouseT2/operational/t2ReceptionPersistence.qa.ts
A	src/features/warehouseT2/operational/t2RepartoTransaction.qa.ts
A	src/features/warehouseT2/warehouseT2BalanceFixtures.qa.ts
A	src/features/warehouseT2/warehouseT2BalanceQaModel.qa.ts
A	src/features/warehouseT2/warehouseT2BoardLedger.qa.ts
A	src/features/warehouseT2/warehouseT2CargaListQaModel.qa.ts
A	src/features/warehouseT2/warehouseT2ClearProduct.qa.ts
A	src/features/warehouseT2/warehouseT2CrossViewRegression.qa.ts
A	src/features/warehouseT2/warehouseT2DemoSourcesFixtures.qa.ts
A	src/features/warehouseT2/warehouseT2DispatchBoard.qa.ts
A	src/features/warehouseT2/warehouseT2DispatchLoadConversion.qa.ts
A	src/features/warehouseT2/warehouseT2DispatchProjection.qa.ts
A	src/features/warehouseT2/warehouseT2DispatchSequence.qa.ts
A	src/features/warehouseT2/warehouseT2DispatchSheet.qa.ts
A	src/features/warehouseT2/warehouseT2Fb04Baseline.qa.ts
A	src/features/warehouseT2/warehouseT2Fb04NoCrate.qa.ts
A	src/features/warehouseT2/warehouseT2MockDispatchLifecycle.qa.ts
A	src/features/warehouseT2/warehouseT2MockFleet.qa.ts
A	src/features/warehouseT2/warehouseT2MockInventory.qa.ts
A	src/features/warehouseT2/warehouseT2MulticrateFixtures.qa.ts
A	src/features/warehouseT2/warehouseT2MulticrateQaModel.qa.ts
A	src/features/warehouseT2/warehouseT2NumericQaEditing.qa.ts
A	src/features/warehouseT2/warehouseT2PartialDispatchModel.qa.ts
A	src/features/warehouseT2/warehouseT2QaCaptureEligibility.qa.ts
A	src/features/warehouseT2/warehouseT2QaCaptureIdentity.qa.ts
A	src/features/warehouseT2/warehouseT2QaCrateTypes.qa.ts
A	src/features/warehouseT2/warehouseT2QaHmiEvidenceProjection.qa.ts
A	src/features/warehouseT2/warehouseT2QaLogisticsContext.qa.ts
A	src/features/warehouseT2/warehouseT2QaMovementModel.qa.ts
A	src/features/warehouseT2/warehouseT2QaRegistrationModel.qa.ts
A	src/features/warehouseT2/warehouseT2QaReweighing.qa.ts
A	src/features/warehouseT2/warehouseT2QaRouteCatalog.qa.ts
A	src/features/warehouseT2/warehouseT2QaShortcuts.qa.ts
A	src/features/warehouseT2/warehouseT2QaSource.qa.ts
A	src/features/warehouseT2/warehouseT2QaTicketModel.qa.ts
A	src/features/warehouseT2/warehouseT2QaTraceabilityModel.qa.ts
A	src/features/warehouseT2/warehouseT2ReceptionContextAdapter.qa.ts
A	src/features/warehouseT2/warehouseT2RouteContextAdapter.qa.ts
A	src/features/warehouseT2/warehouseT2SalesOrderEligibility.qa.ts
A	src/features/warehouseT2/warehouseT2SalesOrderMapping.qa.ts
A	src/features/warehouseT2/warehouseT2SalesOrderQaProjection.qa.ts
A	src/features/warehouseT2/warehouseT2SalesOrderSource.qa.ts
A	src/features/warehouseT2/warehouseT2ScaleSimulator.qa.ts
A	src/features/warehouseT2/warehouseT2SharePointSalesOrderAdapter.qa.ts
A	src/features/warehouseT2/warehouseT2SharedAvailabilityLedger.qa.ts
A	src/features/warehouseT2/warehouseT2T1Diagnostics.qa.ts
A	src/features/warehouseT2/warehouseT2VisualContract.qa.ts
A	src/features/warehouseT2/warehouseT2WeighingCalculations.qa.ts
A	src/features/warehouseT2/warehouseT2WeighingHmi.qa.ts
A	src/qaDemo/artifact.qa.mjs
A	src/qaDemo/captureEquivalence.qa.ts
A	src/qaDemo/dispatchB3B.qa.ts
A	src/qaDemo/dispatchB3BFixtures.ts
A	src/qaDemo/dispatchExperiment.qa.ts
A	src/qaDemo/dispatchExperimentFixtures.ts
A	src/qaSharePoint/fixtures.ts
A	supabase/functions/warehouse-t2-sharepoint-qa-read/handler.qa.ts
A	supabase/functions/warehouse-t2-sharepoint-spike/warehouseT2SharePointSpike.qa.ts
```

### Documentación (177)

```text
M	docs/ARCHITECTURE.md
A	docs/F2_FB04_IMPLEMENTATION_READINESS.md
A	docs/F2_HMI_FEEDBACK_01_QA.md
A	docs/F2_HMI_FEEDBACK_02_QA.md
A	docs/F2_MONDAY_01A_QA_HANDOFF.md
A	docs/F2_MOVEMENTS_01C_FUNCTIONAL_ALIGNMENT.md
A	docs/F2_MOVEMENTS_QA_DEMO_2026-11-06.md
A	docs/F2_UI_FIX04_QA.md
M	docs/HANDOFF.md
M	docs/PROJECT_STATUS.md
M	docs/ROADMAP.md
A	docs/WAREHOUSE_T2_20261027_FUNCTIONAL_RECONCILIATION.md
A	docs/WAREHOUSE_T2_F2_ASSIGNMENT_FOLLOWUP.md
A	docs/WAREHOUSE_T2_F2_B3B_DISPATCH_CYCLE_MOCK.md
A	docs/WAREHOUSE_T2_F2_B3B_E2E_MOCK.md
A	docs/WAREHOUSE_T2_F2_B3B_FLEET_MOCK.md
A	docs/WAREHOUSE_T2_F2_B3B_SPEC.md
A	docs/WAREHOUSE_T2_HMI_PARITY_AUDIT.md
A	docs/WAREHOUSE_T2_HW01_LOCAL_TCP_QA.md
A	docs/WAREHOUSE_T2_PHASE2_STATUS.md
A	docs/WAREHOUSE_T2_R2_CONCEPTUAL_MODEL.md
A	docs/WAREHOUSE_T2_R3_SHAREPOINT_QUANTITY_DISCOVERY.md
A	docs/WAREHOUSE_T2_R4_2_C_QA_DESIGN_PROPOSAL.md
A	docs/WAREHOUSE_T2_R7_SHAREPOINT_INTEGRATION_QA.md
A	docs/WAREHOUSE_T2_REBASELINE_V11.md
A	docs/WAREHOUSE_T2_SALES_ORDER_ELIGIBILITY.md
A	docs/WAREHOUSE_T2_SALES_ORDER_SOURCE_DISCOVERY.md
A	docs/WAREHOUSE_T2_SHAREPOINT_QA_READ.md
A	docs/WAREHOUSE_T2_WEIGHING_LISTS_CONTRACT.md
A	docs/adr/0008-warehouse-t2-sales-order-integration.md
M	docs/adr/README.md
A	docs/db02l/DB02L_P06_TI_DECISIONS_APPROVED_20261120.md
A	docs/db02n/DB02N_G1_APLICADO_20261124.md
A	docs/db02n/DB02N_G1_FORWARD_MIGRATION_INPUT.sql
A	docs/f2/CHECKLIST_DEPLOY_NETLIFY.md
A	docs/f2/F2_T2_A1_ACTA_EJECUCION_20261124.md
A	docs/f2/F2_T2_A2_ACTA_CIERRE_CON_EXCEPCION_20261124.md
A	docs/f2/F2_T2_A2_CI_PREP_20261124.md
A	docs/f2/F2_T2_A2_HARDENING_PREP_20261124.md
A	docs/f2/F2_T2_A2_PREP_ACTA_CIERRE_20261124.md
A	docs/f2/F2_T2_A2_QA_PREP_20261124.md
A	docs/f2/F2_T2_A2_RBAC_REVIEW_20261124.md
A	docs/f2/F2_T2_ACTIVACION_CONTROLADA_INT04_20261124.md
A	docs/f2/F2_T2_INT02_CONTRATO_DOMINIO_20261124.md
A	docs/f2/F2_T2_INT03_INVENTARIO_RESERVAS_20261124.md
A	docs/f2/F2_T2_INT04B_DEPENDENCIAS_Y_DECISIONES_20261124.md
A	docs/f2/F2_T2_INT04_A1_TI_VENTANA_RIESGO_20261124.md
A	docs/f2/F2_T2_INT04_PERSISTENCIA_TRANSACCIONAL_20261124.md
A	docs/f2/F2_T2_INTEGRACION_OPERATIVA_INICIO_20261124.md
A	docs/f2/F2_T2_PERSISTENCIA_PLAN_20261125.md
A	docs/f2/INT_F03_5C3_PERIMETRO_OFFLINE.md
A	docs/f2/INT_F03_5C5_RUTAS_T1.md
A	docs/f2/INT_F03_5C_LECTURA_T1.md
A	docs/f2/INT_F03_5_ENSAYO_LOCAL.md
A	docs/f2/INT_F03_7_NET09_RO.md
A	docs/f2/evidencia-int-f03-5-local/compras.png
A	docs/f2/evidencia-int-f03-5-local/modulos.png
A	docs/f2/evidencia-int-f03-5-local/multijaba.png
A	docs/f2/evidencia-int-f03-5-local/pesaje.png
A	docs/f2/evidencia-int-f03-5c2/compras.png
A	docs/f2/evidencia-int-f03-5c2/hmi-modo-pesaje.png
A	docs/f2/evidencia-int-f03-5c2/hmi-seleccion.png
A	docs/f2/evidencia-int-f03-5c2/modulos.png
A	docs/f2/evidencia-int-f03-5c2/multijaba-cero.png
A	docs/f2/evidencia-int-f03-5c2/multijaba-historial.png
A	docs/f2/evidencia-int-f03-5c2/multijaba-pendiente.png
A	docs/f2/evidencia-int-f03-5c2/pesaje.png
A	docs/f2/evidencia-int-f03-5c5a/01-rutas.png
A	docs/f2/evidencia-int-f03-5c5a/02-compras.png
A	docs/f2/evidencia-int-f03-5c5a/03-hmi.png
A	docs/f2/net09-ro/F3C3_EDGE_PAQUETES.txt
A	docs/f2/net09-ro/F3C3_EDGE_SHA256.txt
A	docs/f2/net09-ro/F3C_D2_PENDIENTE.md
A	docs/f2/net09-ro/F3C_EDGE_ALCANCE.md
A	docs/f2/net09-ro/F3C_PREFLIGHT_POSTFLIGHT.md
A	docs/f2/net09-ro/F3D1_SOLICITUD_D2.md
A	docs/f2/net09-ro/F5A_MANIFIESTO_CORTE.txt
A	docs/f2/net09-ro/F5A_PAQUETE_OPERATIVO.md
A	docs/f2/net09-ro/F5B_ADVISORS_BASELINE_SANITIZED.json
A	docs/f2/net09-ro/F5B_COLUMNAS_ADVISORS_SELECT.sql
A	docs/f2/net09-ro/F5B_CONEXION_Y_RIESGO.md
A	docs/f2/net09-ro/F5B_DIAGNOSTICO_SELECT.sql
A	docs/f2/net09-ro/F5B_DRY_RUN_PREPARADO.ps1
A	docs/f2/net09-ro/F5B_INSTALAR_OPERADOR.ps1
A	docs/f2/net09-ro/F5B_POSTFLIGHT_COMPLEMENTO_SELECT.sql
A	docs/f2/net09-ro/F5B_PRUEBA_MIGRADOR.ps1
A	docs/f2/net09-ro/F5B_REVISION_MANUAL.md
A	docs/f2/net09-ro/F5B_REVISION_MANUAL_SELECT.sql
A	docs/f2/net09-ro/F5C_F6_OPERACION_PREPARADA.md
A	docs/f2/net09-ro/F6_GUION_CERTIFICACION.md
A	docs/f2/net09-ro/OPERACION_Y_VIAS.md
A	docs/f2/net09-ro/backend_candidate.sql
A	docs/f2/net09-ro/desactivacion_candidata.sql
A	docs/f2/net09-ro/desactivacion_local.sql
A	docs/f2/net09-ro/ejecutar_f3c3e_privado_pg17.ps1
A	docs/f2/net09-ro/ejecutar_f3c_t2.ps1
A	docs/f2/net09-ro/ejecutar_local.ps1
A	docs/f2/net09-ro/enum_transaccion_local.sql
A	docs/f2/net09-ro/f3c2_p06_correccion.sql
A	docs/f2/net09-ro/f3c2_p06_firmas.sql
A	docs/f2/net09-ro/f3c2_rutas_positivas.sql
A	docs/f2/net09-ro/f3c2_training_verifier.sql
A	docs/f2/net09-ro/f3c_arranque_pg17.sql
A	docs/f2/net09-ro/f3c_cadena_completa.sql
A	docs/f2/net09-ro/f3c_g4_preparacion.sql
A	docs/f2/net09-ro/f3c_p07_correccion_local.sql
A	docs/f2/net09-ro/f3c_t2_correccion_local.sql
A	docs/f2/net09-ro/f3c_t2_exposicion.sql
A	docs/f2/net09-ro/f3c_t2_regresion.sql
A	docs/f2/net09-ro/f5a_concesion_plantilla.sql
A	docs/f2/net09-ro/f5a_revocacion_plantilla.sql
A	docs/f2/net09-ro/file_assets_heredado_local.sql
A	docs/f2/net09-ro/helpers_heredados_local.sql
A	docs/f2/net09-ro/inventario_solo_lectura.sql
A	docs/f2/net09-ro/migracion_revision/20261127223826_net09_scoped_read_candidate.sql
A	docs/f2/net09-ro/migracion_revision/20261128011605_net09_ro_integrated_candidate.sql
A	docs/f2/net09-ro/migracion_revision/20261128194132_net09_ro_f3d_candidate.sql
A	docs/f2/net09-ro/migracion_revision/SHA256SUMS.txt
A	docs/f2/net09-ro/netlify.conectado.propuesta.toml
A	docs/f2/net09-ro/postflight_f3d_gate_solo_lectura.sql
A	docs/f2/net09-ro/postflight_solo_lectura.sql
A	docs/f2/net09-ro/preflight_f3d_gate_solo_lectura.sql
A	docs/f2/net09-ro/preflight_gate_solo_lectura.sql
A	docs/f2/net09-ro/preflight_hashes_solo_lectura.sql
A	docs/f2/net09-ro/pruebas_f3a.sql
A	docs/f2/net09-ro/pruebas_f3a_antes.sql
A	docs/f2/net09-ro/pruebas_local.sql
A	docs/f2/net09-ro/reactivacion_local.sql
A	docs/f2/net09-ro/recuperacion_candidata.sql
A	docs/f2/net09-ro/regresion_local.sql
A	docs/f2/net09-ro/reversion_local.sql
A	docs/f2/net09-ro/rpc_heredadas_local.sql
A	docs/f2/propuestas-int-f03-7/CONTRATO.md
A	docs/f2/propuestas-int-f03-7/casos_prueba.sql
A	docs/f2/propuestas-int-f03-7/diseno_consultas.sql
A	docs/f2/propuestas-int-f03-7/experimental_local/ejecutar_desechable.ps1
A	docs/f2/propuestas-int-f03-7/experimental_local/prototipo.sql
A	docs/f2/propuestas-int-f03-7/experimental_local/pruebas.sql
A	docs/handoff/F2_GO_OPERATIVO.md
M	docs/handoff/F2_WAREHOUSE_DISPATCH.md
A	docs/int04/INT04_A1_ROLLBACK_REVIEW.sql
A	docs/int04/INT04_A1_SCHEMA_ONLY_REVIEW.sql
A	docs/int04/INT04_A2_RBAC_PROVISION_REVIEW.sql
A	docs/int04/INT04_A2_RBAC_ROLLBACK_REVIEW.sql
A	docs/int04/INT04_PRIVATE_COMMANDS_REVIEW.sql
A	docs/int04/INT04_RELATIONAL_SCHEMA_REVIEW.sql
A	docs/int04b/DB02N_G1_FORWARD_RECONCILIATION_REVIEW.sql
A	docs/persist06/PERSIST06_CLOUD_AUTH_BRIDGE_CANDIDATE.sql
A	docs/persist06/PERSIST06_CLOUD_AUTH_SCOPE_CANDIDATE.sql
A	docs/persist06/PERSIST06_CLOUD_CAPABILITIES_CANDIDATE.sql
A	docs/persist06/PERSIST06_CLOUD_CONNECTION_CERTIFICATION.md
A	docs/persist06/PERSIST06_CLOUD_EVIDENCE_CANDIDATE.sql
A	docs/persist06/PERSIST06_CLOUD_INSTALLATION_GATES.md
A	docs/persist06/PERSIST06_CLOUD_READ_ROLES_CANDIDATE.sql
A	docs/persist06/PERSIST06_CLOUD_RO_ACTIVATION_CHECKLIST.md
A	docs/persist06/PERSIST06_CLOUD_SCHEMA_CANDIDATE.sql
A	docs/persist06/PERSIST06_CLOUD_SCHEMA_ROLLBACK_REVIEW.sql
A	docs/persist06/PERSIST06_CLOUD_WRITE_CORE_CANDIDATE.sql
A	docs/persist06/PERSIST06_CLOUD_WRITE_GATE_CANDIDATE.sql
A	docs/persist06/PERSIST06_DISPATCH_DISPOSABLE.sql
A	docs/persist06/PERSIST06_DISPATCH_READ_DISPOSABLE.sql
A	docs/persist06/PERSIST06_EVIDENCE_NETLIFY_QA.md
A	docs/persist06/PERSIST06_HOSTED_READ_GATE_DISPOSABLE.sql
A	docs/persist06/PERSIST06_IDENTITY_DISPOSABLE.sql
A	docs/persist06/PERSIST06_OPERATIONS_READ_DISPOSABLE.sql
A	docs/persist06/PERSIST06_RECEPTION_DISPOSABLE.sql
A	docs/persist06/PERSIST06_REPARTO_DISPOSABLE.sql
A	docs/persist06/PERSIST06_SECURITY_DISPOSABLE.sql
A	docs/persist06/persist06DriverTransaction.ts
A	docs/persist06/persist06Evidence.review.ts
A	docs/persist06/persist06HostedAuth.ts
A	docs/persist06/persist06HostedChannels.ts
A	docs/persist06/persist06HostedSqlPort.ts
A	docs/persist06/persist06HostedWriteSqlPort.ts
A	docs/persist06/persist06HttpBoundary.ts
A	docs/phase2-qa-readonly.md
A	docs/qa-compras-version-cv.md
```

### Otros frentes / revisión manual (165)

```text
A	.gitattributes
M	.gitignore
A	qa-demo.html
A	qa-hardware.html
A	qa-persistence-cloud.html
A	qa-persistence.html
A	qa-sharepoint/index.html
M	src/App.tsx
M	src/components/layout/AppHeader.tsx
M	src/config/navigation.ts
M	src/config/roles.ts
M	src/features/auth/SupabaseAuthAdapter.ts
A	src/features/auth/readSupabaseProfile.ts
A	src/features/driverRepartoT2/DriverRepartoT2Page.tsx
A	src/features/driverRepartoT2/driverRepartoT2QaModel.ts
M	src/features/routing/AppRouter.tsx
M	src/features/routing/guards.tsx
M	src/features/routing/moduleRoutes.ts
A	src/features/warehouseT2/IntF035HmiContextQa.tsx
A	src/features/warehouseT2/IntF035PurchasesQa.tsx
A	src/features/warehouseT2/IntF035PurchasesTable.tsx
A	src/features/warehouseT2/IntF035RouteSyntheticBrowser.tsx
A	src/features/warehouseT2/LocalTcpReadonlyScaleProvider.ts
A	src/features/warehouseT2/P07ProductivePage.tsx
A	src/features/warehouseT2/P07ReadWorkspace.tsx
A	src/features/warehouseT2/P07T1ReadCandidate.tsx
A	src/features/warehouseT2/SimulatorScaleProvider.ts
A	src/features/warehouseT2/WarehouseT2BalanceQa.tsx
A	src/features/warehouseT2/WarehouseT2BoardPartial.tsx
A	src/features/warehouseT2/WarehouseT2DemoSourcesContent.tsx
A	src/features/warehouseT2/WarehouseT2DemoSourcesView.tsx
A	src/features/warehouseT2/WarehouseT2DispatchBoard.css
A	src/features/warehouseT2/WarehouseT2DispatchBoard.tsx
A	src/features/warehouseT2/WarehouseT2DispatchCustomerBlocks.tsx
A	src/features/warehouseT2/WarehouseT2DispatchDetail.tsx
A	src/features/warehouseT2/WarehouseT2DispatchSheet.tsx
A	src/features/warehouseT2/WarehouseT2MulticrateQa.tsx
A	src/features/warehouseT2/WarehouseT2PartialDispatch.tsx
A	src/features/warehouseT2/WarehouseT2PreviewPage.tsx
A	src/features/warehouseT2/WarehouseT2QaMovementsView.tsx
A	src/features/warehouseT2/WarehouseT2QaNumericTouchPad.tsx
A	src/features/warehouseT2/WarehouseT2QaPage.tsx
A	src/features/warehouseT2/WarehouseT2QaTraceabilityView.tsx
A	src/features/warehouseT2/WarehouseT2R7Navigation.tsx
A	src/features/warehouseT2/WarehouseT2R7Presentation.tsx
A	src/features/warehouseT2/WarehouseT2SalesOrdersQaView.tsx
A	src/features/warehouseT2/WarehouseT2ScheduledPurchasesQa.tsx
A	src/features/warehouseT2/WarehouseT2SharedDispatchBoard.tsx
A	src/features/warehouseT2/WarehouseT2WeighingFocus.css
A	src/features/warehouseT2/WarehouseT2WeighingHmi.tsx
A	src/features/warehouseT2/index.ts
A	src/features/warehouseT2/intF035MulticrateGate.ts
A	src/features/warehouseT2/intF035PurchaseTypes.ts
A	src/features/warehouseT2/intF035RouteBrowser.ts
A	src/features/warehouseT2/intF035RouteSynthetic.ts
A	src/features/warehouseT2/intF035Synthetic.ts
A	src/features/warehouseT2/intF035T1Read.ts
A	src/features/warehouseT2/operational/int04bSourceBindingGate.ts
A	src/features/warehouseT2/operational/t2DispatchBinding.ts
A	src/features/warehouseT2/operational/t2DispatchTransaction.ts
A	src/features/warehouseT2/operational/t2DomainContract.ts
A	src/features/warehouseT2/operational/t2InventoryContract.ts
A	src/features/warehouseT2/operational/t2PermissionsBoundary.ts
A	src/features/warehouseT2/operational/t2PersistentReceipt.ts
A	src/features/warehouseT2/operational/t2QaPersistence.ts
A	src/features/warehouseT2/operational/t2ReceptionPersistence.ts
A	src/features/warehouseT2/operational/t2RepartoTransaction.ts
A	src/features/warehouseT2/scaleProvider.ts
A	src/features/warehouseT2/types.ts
A	src/features/warehouseT2/useScaleReadings.ts
A	src/features/warehouseT2/warehouseT2BalanceQaModel.ts
A	src/features/warehouseT2/warehouseT2BoardLedger.ts
A	src/features/warehouseT2/warehouseT2CargaListQaModel.ts
A	src/features/warehouseT2/warehouseT2DemoSourcesModel.ts
A	src/features/warehouseT2/warehouseT2DemoSourcesSource.ts
A	src/features/warehouseT2/warehouseT2DispatchBoardModel.ts
A	src/features/warehouseT2/warehouseT2DispatchLoadConversion.ts
A	src/features/warehouseT2/warehouseT2DispatchProjection.ts
A	src/features/warehouseT2/warehouseT2DispatchSequenceModel.ts
A	src/features/warehouseT2/warehouseT2DispatchSheetModel.ts
A	src/features/warehouseT2/warehouseT2MockDispatchLifecycle.ts
A	src/features/warehouseT2/warehouseT2MockFleet.ts
A	src/features/warehouseT2/warehouseT2MockFleetLoad.ts
A	src/features/warehouseT2/warehouseT2MockInventory.ts
A	src/features/warehouseT2/warehouseT2MockInventoryAvailability.ts
A	src/features/warehouseT2/warehouseT2MulticrateQaModel.ts
A	src/features/warehouseT2/warehouseT2NumericQaEditing.ts
A	src/features/warehouseT2/warehouseT2PartialDispatchModel.ts
A	src/features/warehouseT2/warehouseT2PurchaseReceptionQa.ts
A	src/features/warehouseT2/warehouseT2PurchaseT1Source.ts
A	src/features/warehouseT2/warehouseT2QaCaptureEligibility.ts
A	src/features/warehouseT2/warehouseT2QaCaptureSnapshot.ts
A	src/features/warehouseT2/warehouseT2QaCrateTypes.ts
A	src/features/warehouseT2/warehouseT2QaHmiEvidenceProjection.ts
A	src/features/warehouseT2/warehouseT2QaLogisticsContext.ts
A	src/features/warehouseT2/warehouseT2QaMovementModel.ts
A	src/features/warehouseT2/warehouseT2QaRegistrationModel.ts
A	src/features/warehouseT2/warehouseT2QaRouteCatalog.ts
A	src/features/warehouseT2/warehouseT2QaShortcuts.ts
A	src/features/warehouseT2/warehouseT2QaSupabaseSource.ts
A	src/features/warehouseT2/warehouseT2QaTicketModel.ts
A	src/features/warehouseT2/warehouseT2QaTraceabilityModel.ts
A	src/features/warehouseT2/warehouseT2QaWeighingMode.ts
A	src/features/warehouseT2/warehouseT2ReceptionContextAdapter.ts
A	src/features/warehouseT2/warehouseT2ReceptionContextSource.ts
A	src/features/warehouseT2/warehouseT2RouteContextAdapter.ts
A	src/features/warehouseT2/warehouseT2RouteContextSource.ts
A	src/features/warehouseT2/warehouseT2SalesOrderEligibility.ts
A	src/features/warehouseT2/warehouseT2SalesOrderMapping.ts
A	src/features/warehouseT2/warehouseT2SalesOrderQaProjection.ts
A	src/features/warehouseT2/warehouseT2SalesOrderReplication.ts
A	src/features/warehouseT2/warehouseT2SalesOrderSource.ts
A	src/features/warehouseT2/warehouseT2SalesRecordAdapter.ts
A	src/features/warehouseT2/warehouseT2SharePointSalesOrderAdapter.ts
A	src/features/warehouseT2/warehouseT2SharedAvailabilityLedger.ts
A	src/features/warehouseT2/warehouseT2StatusLabels.ts
A	src/features/warehouseT2/warehouseT2T1Diagnostics.ts
A	src/features/warehouseT2/weighingCalculations.ts
M	src/index.css
M	src/lib/supabase.ts
A	src/qaDemo/WarehouseT2B3BExperiment.tsx
A	src/qaDemo/WarehouseT2DispatchExperiment.tsx
A	src/qaDemo/dispatchB3BEntry.d.ts
A	src/qaDemo/dispatchB3BModel.ts
A	src/qaDemo/dispatchExperimentModel.ts
A	src/qaDemo/main.tsx
A	src/qaDemo/style.css
A	src/qaHardware/HardwareQaApp.tsx
A	src/qaHardware/main.tsx
A	src/qaPersistence/DispatchPersistencePanel.tsx
A	src/qaPersistence/EvidenceLocalReview.tsx
A	src/qaPersistence/OperationsPersistencePanel.tsx
A	src/qaPersistence/R7ConnectedSurface.tsx
A	src/qaPersistence/cloudFunctionalTransport.review.ts
A	src/qaPersistence/cloudMain.tsx
A	src/qaPersistence/cloudReadTransport.ts
A	src/qaPersistence/dispatchContract.ts
A	src/qaPersistence/dispatchController.ts
A	src/qaPersistence/evidenceLocalContract.ts
A	src/qaPersistence/main.tsx
A	src/qaPersistence/operationsContract.ts
A	src/qaPersistence/operationsController.ts
A	src/qaPersistence/r7Connected.css
A	src/qaSharePoint/QaView.tsx
A	src/qaSharePoint/config.ts
A	src/qaSharePoint/live.tsx
A	src/qaSharePoint/main.tsx
A	src/qaSharePoint/snapshot.ts
A	src/qaSharePoint/style.css
M	src/types/auth.ts
M	src/types/database.ts
M	src/vite-env.d.ts
A	supabase/functions/_shared/persist06EdgeRuntime.review.ts
A	supabase/functions/_shared/persist06HostedSqlTransport.review.ts
A	supabase/functions/_shared/warehouseT2SharePointDelta.ts
A	supabase/functions/_shared/warehouseT2SharePointSpike.ts
A	supabase/functions/t2-inventory-pilot/handler.ts
A	supabase/functions/t2-inventory-pilot/handler_test.ts
A	supabase/functions/t2-inventory-pilot/index.ts
A	supabase/functions/t2-permissions/index.ts
A	supabase/functions/warehouse-t2-sharepoint-qa-read/deno.json
A	supabase/functions/warehouse-t2-sharepoint-qa-read/handler.ts
A	supabase/functions/warehouse-t2-sharepoint-qa-read/index.ts
A	supabase/functions/warehouse-t2-sharepoint-spike/index.ts
A	supabase/functions/warehouse-t2-sharepoint-spike/mappingDiagnostic.ts
```

## Publicadora → NET-09: 475 rutas

`bd68c50546b239f8acc8f5950177b058b156296a` → `912a1a33f3093d9519d8604487a06fc5cb768fff`

### Implementación NET-09 candidata (8)

```text
A	src/features/warehouseT2/P07T1ReadPanel.tsx
A	src/features/warehouseT2/intF037MinimalRoute.ts
A	src/features/warehouseT2/intF037MinimalRpcTransport.ts
A	src/t1ReadLocal/Net09ReadCandidate.tsx
A	src/t1ReadLocal/main.tsx
A	src/t1ReadLocal/panel.tsx
A	src/t1ReadLocal/style.css
A	t1-read-local.html
```

### NET-08 / standalone (revisar) (11)

```text
M	.github/workflows/f2-r7-standalone-qa-checks.yml
A	docs/f2/F2_T2_CONSOLIDACION_STANDALONE_20261125.md
A	docs/f2/evidencia-net08-qa/01-rutas.png
A	docs/f2/evidencia-net08-qa/02-compra.png
A	docs/f2/evidencia-net08-qa/03-hmi.png
A	scripts/qa/standalone-virtual-loader.mjs
M	src/features/warehouseT2/WarehouseT2StandaloneMounted.qa.mjs
M	src/features/warehouseT2/WarehouseT2StandalonePreview.tsx
M	src/features/warehouseT2/WarehouseT2StandaloneSources.tsx
M	src/features/warehouseT2/warehouseT2StandaloneQaContext.ts
M	src/qaDemo/WarehouseT2StandaloneQaApp.tsx
```

### Migraciones y persistencia (16)

```text
A	supabase/migrations/20261030153122_t1_mileage_report_read_access.sql
A	supabase/migrations/20261120234559_t2_private_permissions_foundation_db02m.sql
A	supabase/migrations/20261120234927_t2_p06_private_commands_inheritance_revocation_db02n.sql
A	supabase/migrations/20261124181213_db02n_g1_forward_reconciliation.sql
A	supabase/migrations/20261124181241_t2_int04_a1_schema_only.sql
A	supabase/migrations/20261125163601_persist06_cloud_qa_schema_only.sql
A	supabase/migrations/20261125164740_persist06_cloud_read_roles.sql
A	supabase/migrations/20261125170605_persist06_cloud_auth_bridge.sql
A	supabase/migrations/20261125172327_persist06_cloud_write_core.sql
A	supabase/migrations/20261125172341_persist06_cloud_write_gate.sql
A	supabase/migrations/20261125175650_persist06_cloud_r7_capabilities.sql
A	supabase/migrations/20261125192240_persist06_cloud_evidence.sql
A	supabase/migrations/20261125225754_persist07_closed_rpc_install.sql
A	supabase/migrations/20261128181532_persist07_sales_order_replica.sql
A	supabase/migrations/20261128190329_persist07_worker_control.sql
A	supabase/migrations/20261128194132_net09_ro_f3d_candidate.sql
```

### Data / PERSIST-07 (40)

```text
A	.github/workflows/persist07-sales-order-replica.yml
A	.github/workflows/persist07-sharepoint-delta.yml
A	docs/f2/PERSIST07_SALIDA_PRODUCTIVA_T2.md
A	docs/persist07/PERSIST07_CLOSED_INSTALL_ROLLBACK_REVIEW.sql
A	docs/persist07/PERSIST07_CONTEXT_CATALOG_DISPOSABLE.sql
A	docs/persist07/PERSIST07_CUTOVER_READINESS_PREFLIGHT.sql
A	docs/persist07/PERSIST07_GRAPH_DELTA_SPIKE.md
A	docs/persist07/PERSIST07_HOSTED_T2_PARITY_DISPOSABLE.sql
A	docs/persist07/PERSIST07_IDENTITY_PERMISSIONS_DISPOSABLE.sql
A	docs/persist07/PERSIST07_INTEGRATED_ACCEPTANCE.md
A	docs/persist07/PERSIST07_LOAD_CLASSIFICATION_PREFLIGHT.sql
A	docs/persist07/PERSIST07_OPENING_REFERENCE_PREFLIGHT.sql
A	docs/persist07/PERSIST07_OPERATIONAL_IDENTITY_DISPOSABLE.sql
A	docs/persist07/PERSIST07_PRODUCTIVE_DATA_ONBOARDING.md
A	docs/persist07/PERSIST07_RPC_TRANSPORT_DISPOSABLE.sql
A	docs/persist07/PERSIST07_SALES_ORDER_REPLICATION_CONTRACT.md
A	docs/persist07/PERSIST07_SALES_ORDER_REPLICA_DISPOSABLE.sql
A	docs/persist07/PERSIST07_SALES_ORDER_REPLICA_MODEL.md
A	docs/persist07/PERSIST07_SOURCE_MAP_AND_LOAD_CLASSIFICATION.md
A	docs/persist07/PERSIST07_T1_SOURCE_PREFLIGHT.sql
A	scripts/qa/packPersist07ClosedInstall.mjs
A	scripts/qa/persist07ClosedCatalogFingerprint.sql
A	scripts/qa/persist07ConnectedReadAllModules.qa.tsx
A	scripts/qa/persist07ConnectedReadUi.qa.tsx
A	scripts/qa/persist07FrontendRpc.qa.ts
A	scripts/qa/persist07IdentityPermissions.qa.mjs
A	scripts/qa/persist07OpeningManifest.mjs
A	scripts/qa/persist07OpeningManifest.qa.mjs
A	scripts/qa/persist07OperationalIdentity.qa.mjs
A	scripts/qa/persist07PostgrestHttp.qa.mjs
A	scripts/qa/persist07RpcTransport.qa.mjs
A	scripts/qa/persist07SalesOrderReplica.qa.mjs
A	scripts/qa/persist07SalesOrderReplication.qa.ts
A	scripts/qa/persist07SharePointGraphDelta.qa.ts
A	scripts/qa/validatePersist07Opening.mjs
A	src/features/warehouseT2/persist07AccessPolicy.ts
A	src/features/warehouseT2/persist07AuthenticatedBinding.ts
A	src/features/warehouseT2/persist07ContextCatalog.ts
A	src/features/warehouseT2/persist07OperationalBinding.ts
A	src/features/warehouseT2/persist07RpcTransport.ts
```

### Infraestructura y dependencias (9)

```text
M	.env.example
M	netlify.toml
M	package-lock.json
M	package.json
M	supabase/config.toml
M	tsconfig.json
A	vite.persistence-cloud.config.ts
A	vite.persistence.config.ts
A	vite.t1-local.config.ts
```

### Herramientas operativas (5)

```text
A	docs/f2/net09-ro/F5C_BUILD_LOCAL.ps1
A	docs/f2/net09-ro/F5C_CONCESION_OPERADOR.ps1
A	docs/f2/net09-ro/F5C_PREPARAR_DRAFT.ps1
A	scripts/ops/net09F5cProfile.mjs
A	scripts/ops/net09F5cScan.mjs
```

### Pruebas y CI (150)

```text
A	.github/workflows/db02n-g4-disposable-postgres.yml
A	.github/workflows/f2-t2-a1-integration-schema-ci.yml
A	.github/workflows/f2-t2-a2-rbac-disposable.yml
A	.github/workflows/f2-t2-controlled-activation-gates.yml
A	.github/workflows/f2-t2-int02-domain-contract.yml
A	.github/workflows/f2-t2-int03-inventory-contract.yml
A	.github/workflows/f2-t2-int04-disposable-postgres.yml
A	.github/workflows/f2-t2-int04b-dependency-gates.yml
A	.github/workflows/f2-t2-operational-foundation-readonly.yml
A	.github/workflows/f2-t2-persist06-disposable.yml
A	.github/workflows/f2-t2-persistence-foundation.yml
A	.github/workflows/f2-t2-security-lock-refresh.yml
A	.github/workflows/f2-t2-security-qa.yml
A	.github/workflows/hostinger-release.yml
A	.github/workflows/net09-f3c-cadena-pg17.yml
A	.github/workflows/net09-f3c2-supabase.yml
A	.github/workflows/net09-f3c3-mileage.yml
A	.github/workflows/net09-f3c3e-inventory.yml
A	.github/workflows/net09-f3c3e-r2-pg17.yml
A	.github/workflows/net09-f3c4-history.yml
A	.github/workflows/net09-f3c4-preflight-gate.yml
A	.github/workflows/net09-f3d-pg17.yml
A	.github/workflows/net09-f5a-frontend.yml
A	.github/workflows/net09-ro-disposable-pg17.yml
A	docs/f2/net09-ro/ejecutar_f3c3_fixture.ps1
A	docs/f2/net09-ro/ejecutar_f3c3_t2_fixture.ps1
A	docs/f2/net09-ro/f3c3_file_assets_fixture.sql
A	docs/f2/net09-ro/f3c3_t2_fixture.sql
A	docs/f2/net09-ro/fixture_f3a.sql
A	docs/f2/net09-ro/fixture_local.sql
A	scripts/hostinger-config.test.mjs
A	scripts/qa/db02nG4Bootstrap.local.sql
A	scripts/qa/db02nG4RealCascade.local.sql
A	scripts/qa/f2T2OperationalReadiness.readonly.sql
A	scripts/qa/int-f03-5-browser.qa.mjs
A	scripts/qa/int-f03-5c2-browser.qa.mjs
A	scripts/qa/int-f03-5c5a-browser.mjs
A	scripts/qa/int-f03-5c5a-empty-env/README.md
A	scripts/qa/int-f03-5c5a-vite.config.ts
A	scripts/qa/int-f03-5c6-browser.qa.mjs
A	scripts/qa/int04A2Rbac.disposable.sql
A	scripts/qa/int04Bootstrap.disposable.sql
A	scripts/qa/int04ConcurrentA.disposable.sql
A	scripts/qa/int04ConcurrentB.disposable.sql
A	scripts/qa/int04ConcurrentFixture.disposable.sql
A	scripts/qa/int04ConcurrentRace.disposable.sh
A	scripts/qa/int04ReferenceDb02M.disposable.sql
A	scripts/qa/int04ReferenceDb02N.disposable.sql
A	scripts/qa/int04TransactionalCommands.disposable.sql
A	scripts/qa/int04bReadOnlyRemoteGates.sql
A	scripts/qa/net09-f4-browser.qa.mjs
A	scripts/qa/net09-f4-vite.config.ts
A	scripts/qa/net09-f5a-vite.config.ts
A	scripts/qa/net09F3c3eEdge.cjs
A	scripts/qa/net09F3c3eInventory.qa.mjs
A	scripts/qa/net09F3c3eP06.ts
A	scripts/qa/net09F3c3eP06Fixture.cjs
A	scripts/qa/net09F3c3ePilot.cjs
A	scripts/qa/net09F3cInventoryHandler.qa.ts
A	scripts/qa/net09F3dDifferential.qa.mjs
A	scripts/qa/net09F3dEdgeOffline.qa.cjs
A	scripts/qa/net09F3dServices.qa.mjs
A	scripts/qa/net09F5aBrowser.qa.mjs
A	scripts/qa/net09F5aBundleCheck.mjs
A	scripts/qa/net09F5aIndividual.qa.mjs
A	scripts/qa/net09F5aInstallCut.mjs
A	scripts/qa/net09F5cProfileOffline.qa.mjs
A	scripts/qa/net09MigrationHistory.qa.mjs
A	scripts/qa/net09MileageStorage.qa.mjs
A	scripts/qa/net09PreflightGate.qa.mjs
A	scripts/qa/net09R2Pg17.qa.cjs
A	scripts/qa/net09SanitizeHistory.mjs
A	scripts/qa/net09SupabaseServices.qa.mjs
A	scripts/qa/package-p06-netlify-ro.sh
A	scripts/qa/persist06-driver/cloud-mounted.qa.tsx
A	scripts/qa/persist06-driver/driver-tls.qa.mjs
A	scripts/qa/persist06-driver/package-lock.json
A	scripts/qa/persist06-driver/package.json
A	scripts/qa/persist06-driver/setup-tls.sh
A	scripts/qa/persist06-edge/bundle-ro.mjs
A	scripts/qa/persist06-edge/bundle-ro.sh
A	scripts/qa/persist06-edge/deno.json
A	scripts/qa/persist06-edge/pack.mjs
A	scripts/qa/persist06-edge/package/deno.json
A	scripts/qa/persist06-edge/package/deno.lock
A	scripts/qa/persist06-edge/package/index.hosted-off.ts
A	scripts/qa/persist06-edge/package/index.hosted-ro.ts
A	scripts/qa/persist06-edge/package/index.ts
A	scripts/qa/persist06-edge/remote-hard-off.ps1
A	scripts/qa/persist06-edge/remote-negative.sh
A	scripts/qa/persist06-edge/runtime.qa.ts
A	scripts/qa/persist06-edge/smoke-package.sh
A	scripts/qa/persist06CloudAuthBridge.qa.ts
A	scripts/qa/persist06CloudAuthBridgeSetup.disposable.sql
A	scripts/qa/persist06CloudAuthScope.qa.ts
A	scripts/qa/persist06CloudBrowserRead.qa.ts
A	scripts/qa/persist06CloudEvidence.qa.ts
A	scripts/qa/persist06CloudMetadataFingerprint.sql
A	scripts/qa/persist06CloudPreflight.sql
A	scripts/qa/persist06CloudReadRoles.qa.ts
A	scripts/qa/persist06CloudSchema.qa.sql
A	scripts/qa/persist06CloudSchemaPostflight.sql
A	scripts/qa/persist06CloudWriteAcl.qa.sql
A	scripts/qa/persist06CloudWriteDispatch.qa.ts
A	scripts/qa/persist06CloudWriteFixture.disposable.sql
A	scripts/qa/persist06CloudWriteGateway.qa.ts
A	scripts/qa/persist06CloudWriteReception.qa.ts
A	scripts/qa/persist06CloudWriteReparto.qa.ts
A	scripts/qa/persist06Evidence.qa.ts
A	scripts/qa/persist06EvidenceUI.qa.tsx
A	scripts/qa/persist06Fixture.disposable.sql
A	scripts/qa/persist06Frontend.qa.tsx
A	scripts/qa/persist06HostedAuth.qa.ts
A	scripts/qa/persist06HostedReadGateway.qa.ts
A	scripts/qa/persist06HostedSqlPort.qa.ts
A	scripts/qa/persist06HostedWriteTransport.qa.ts
A	scripts/qa/persist06Identity.qa.ts
A	scripts/qa/persist06LoopbackServer.ts
A	scripts/qa/persist06OperationsFrontend.qa.tsx
A	scripts/qa/persist06Postgres.qa.ts
A	scripts/qa/persist06Reception.qa.ts
A	scripts/qa/persist06Reparto.qa.ts
A	scripts/qa/persist06Security.qa.ts
A	scripts/qa/scan-p06-netlify-ro.mjs
A	scripts/qa/t1_mileage_report_read_access.sql
A	scripts/qa/t2-a2-preflight.ts
A	scripts/qa/t2-a2-source-gate.mjs
M	src/features/driverRepartoT2/driverRepartoT2QaModel.qa.ts
A	src/features/mileageFuel/mileageFuelReportCsv.qa.ts
A	src/features/warehouseT2/IntF037MinimalPanel.qa.tsx
A	src/features/warehouseT2/P07T1ReadPanel.qa.tsx
M	src/features/warehouseT2/WarehouseT2MulticrateMounted.qa.mjs
M	src/features/warehouseT2/WarehouseT2PurchasesReleaseMounted.qa.mjs
A	src/features/warehouseT2/intF035.qa.ts
A	src/features/warehouseT2/intF035RouteBrowser.qa.ts
A	src/features/warehouseT2/intF035T1Read.qa.ts
A	src/features/warehouseT2/intF037MinimalRoute.qa.ts
A	src/features/warehouseT2/intF037MinimalRpcTransport.qa.ts
A	src/features/warehouseT2/operational/int04bSourceBindingGate.qa.ts
A	src/features/warehouseT2/operational/t2DispatchBinding.qa.ts
A	src/features/warehouseT2/operational/t2DispatchTransaction.qa.ts
A	src/features/warehouseT2/operational/t2DomainContract.qa.ts
A	src/features/warehouseT2/operational/t2InventoryContract.qa.ts
A	src/features/warehouseT2/operational/t2PermissionsBoundary.qa.ts
A	src/features/warehouseT2/operational/t2QaPersistence.qa.ts
A	src/features/warehouseT2/operational/t2ReceptionPersistence.qa.ts
A	src/features/warehouseT2/operational/t2RepartoTransaction.qa.ts
M	src/features/warehouseT2/warehouseT2QaCaptureIdentity.qa.ts
M	src/features/warehouseT2/warehouseT2QaRegistrationModel.qa.ts
M	src/features/warehouseT2/warehouseT2WeighingHmi.qa.ts
```

### Documentación (158)

```text
A	AGENTS.md
M	README.md
M	docs/DEPLOYMENT.md
A	docs/FUNCTIONAL_DECISIONS.md
A	docs/HANDOFF.md
A	docs/HOSTINGER_POSTHOG_RELEASE_RUNBOOK_20261123.md
M	docs/PROJECT_STATUS.md
A	docs/ROADMAP.md
M	docs/adr/0008-warehouse-t2-sales-order-integration.md
A	docs/db02l/DB02L_P06_TI_DECISIONS_APPROVED_20261120.md
A	docs/db02n/DB02N_G1_APLICADO_20261124.md
A	docs/db02n/DB02N_G1_FORWARD_MIGRATION_INPUT.sql
A	docs/f2/CHECKLIST_DEPLOY_NETLIFY.md
D	docs/f2/F2_R7_PRIORIDADES_AUDITORIA_20261125.md
A	docs/f2/F2_T2_A1_ACTA_EJECUCION_20261124.md
A	docs/f2/F2_T2_A2_ACTA_CIERRE_CON_EXCEPCION_20261124.md
A	docs/f2/F2_T2_A2_CI_PREP_20261124.md
A	docs/f2/F2_T2_A2_HARDENING_PREP_20261124.md
A	docs/f2/F2_T2_A2_PREP_ACTA_CIERRE_20261124.md
A	docs/f2/F2_T2_A2_QA_PREP_20261124.md
A	docs/f2/F2_T2_A2_RBAC_REVIEW_20261124.md
A	docs/f2/F2_T2_ACTIVACION_CONTROLADA_INT04_20261124.md
A	docs/f2/F2_T2_INT02_CONTRATO_DOMINIO_20261124.md
A	docs/f2/F2_T2_INT03_INVENTARIO_RESERVAS_20261124.md
A	docs/f2/F2_T2_INT04B_DEPENDENCIAS_Y_DECISIONES_20261124.md
A	docs/f2/F2_T2_INT04_A1_TI_VENTANA_RIESGO_20261124.md
A	docs/f2/F2_T2_INT04_PERSISTENCIA_TRANSACCIONAL_20261124.md
A	docs/f2/F2_T2_INTEGRACION_OPERATIVA_INICIO_20261124.md
A	docs/f2/F2_T2_PERSISTENCIA_PLAN_20261125.md
A	docs/f2/INT_F03_5C3_PERIMETRO_OFFLINE.md
A	docs/f2/INT_F03_5C5_RUTAS_T1.md
A	docs/f2/INT_F03_5C_LECTURA_T1.md
A	docs/f2/INT_F03_5_ENSAYO_LOCAL.md
A	docs/f2/INT_F03_7_NET09_RO.md
A	docs/f2/evidencia-int-f03-5-local/compras.png
A	docs/f2/evidencia-int-f03-5-local/modulos.png
A	docs/f2/evidencia-int-f03-5-local/multijaba.png
A	docs/f2/evidencia-int-f03-5-local/pesaje.png
A	docs/f2/evidencia-int-f03-5c2/compras.png
A	docs/f2/evidencia-int-f03-5c2/hmi-modo-pesaje.png
A	docs/f2/evidencia-int-f03-5c2/hmi-seleccion.png
A	docs/f2/evidencia-int-f03-5c2/modulos.png
A	docs/f2/evidencia-int-f03-5c2/multijaba-cero.png
A	docs/f2/evidencia-int-f03-5c2/multijaba-historial.png
A	docs/f2/evidencia-int-f03-5c2/multijaba-pendiente.png
A	docs/f2/evidencia-int-f03-5c2/pesaje.png
A	docs/f2/evidencia-int-f03-5c5a/01-rutas.png
A	docs/f2/evidencia-int-f03-5c5a/02-compras.png
A	docs/f2/evidencia-int-f03-5c5a/03-hmi.png
A	docs/f2/net09-ro/F3C3_EDGE_PAQUETES.txt
A	docs/f2/net09-ro/F3C3_EDGE_SHA256.txt
A	docs/f2/net09-ro/F3C_D2_PENDIENTE.md
A	docs/f2/net09-ro/F3C_EDGE_ALCANCE.md
A	docs/f2/net09-ro/F3C_PREFLIGHT_POSTFLIGHT.md
A	docs/f2/net09-ro/F3D1_SOLICITUD_D2.md
A	docs/f2/net09-ro/F5A_MANIFIESTO_CORTE.txt
A	docs/f2/net09-ro/F5A_PAQUETE_OPERATIVO.md
A	docs/f2/net09-ro/F5B_ADVISORS_BASELINE_SANITIZED.json
A	docs/f2/net09-ro/F5B_COLUMNAS_ADVISORS_SELECT.sql
A	docs/f2/net09-ro/F5B_CONEXION_Y_RIESGO.md
A	docs/f2/net09-ro/F5B_DIAGNOSTICO_SELECT.sql
A	docs/f2/net09-ro/F5B_DRY_RUN_PREPARADO.ps1
A	docs/f2/net09-ro/F5B_INSTALAR_OPERADOR.ps1
A	docs/f2/net09-ro/F5B_POSTFLIGHT_COMPLEMENTO_SELECT.sql
A	docs/f2/net09-ro/F5B_PRUEBA_MIGRADOR.ps1
A	docs/f2/net09-ro/F5B_REVISION_MANUAL.md
A	docs/f2/net09-ro/F5B_REVISION_MANUAL_SELECT.sql
A	docs/f2/net09-ro/F5C_F6_OPERACION_PREPARADA.md
A	docs/f2/net09-ro/F6_GUION_CERTIFICACION.md
A	docs/f2/net09-ro/OPERACION_Y_VIAS.md
A	docs/f2/net09-ro/backend_candidate.sql
A	docs/f2/net09-ro/desactivacion_candidata.sql
A	docs/f2/net09-ro/desactivacion_local.sql
A	docs/f2/net09-ro/ejecutar_f3c3e_privado_pg17.ps1
A	docs/f2/net09-ro/ejecutar_f3c_t2.ps1
A	docs/f2/net09-ro/ejecutar_local.ps1
A	docs/f2/net09-ro/enum_transaccion_local.sql
A	docs/f2/net09-ro/f3c2_p06_correccion.sql
A	docs/f2/net09-ro/f3c2_p06_firmas.sql
A	docs/f2/net09-ro/f3c2_rutas_positivas.sql
A	docs/f2/net09-ro/f3c2_training_verifier.sql
A	docs/f2/net09-ro/f3c_arranque_pg17.sql
A	docs/f2/net09-ro/f3c_cadena_completa.sql
A	docs/f2/net09-ro/f3c_g4_preparacion.sql
A	docs/f2/net09-ro/f3c_p07_correccion_local.sql
A	docs/f2/net09-ro/f3c_t2_correccion_local.sql
A	docs/f2/net09-ro/f3c_t2_exposicion.sql
A	docs/f2/net09-ro/f3c_t2_regresion.sql
A	docs/f2/net09-ro/f5a_concesion_plantilla.sql
A	docs/f2/net09-ro/f5a_revocacion_plantilla.sql
A	docs/f2/net09-ro/file_assets_heredado_local.sql
A	docs/f2/net09-ro/helpers_heredados_local.sql
A	docs/f2/net09-ro/inventario_solo_lectura.sql
A	docs/f2/net09-ro/migracion_revision/20261127223826_net09_scoped_read_candidate.sql
A	docs/f2/net09-ro/migracion_revision/20261128011605_net09_ro_integrated_candidate.sql
A	docs/f2/net09-ro/migracion_revision/20261128194132_net09_ro_f3d_candidate.sql
A	docs/f2/net09-ro/migracion_revision/SHA256SUMS.txt
A	docs/f2/net09-ro/netlify.conectado.propuesta.toml
A	docs/f2/net09-ro/postflight_f3d_gate_solo_lectura.sql
A	docs/f2/net09-ro/postflight_solo_lectura.sql
A	docs/f2/net09-ro/preflight_f3d_gate_solo_lectura.sql
A	docs/f2/net09-ro/preflight_gate_solo_lectura.sql
A	docs/f2/net09-ro/preflight_hashes_solo_lectura.sql
A	docs/f2/net09-ro/pruebas_f3a.sql
A	docs/f2/net09-ro/pruebas_f3a_antes.sql
A	docs/f2/net09-ro/pruebas_local.sql
A	docs/f2/net09-ro/reactivacion_local.sql
A	docs/f2/net09-ro/recuperacion_candidata.sql
A	docs/f2/net09-ro/regresion_local.sql
A	docs/f2/net09-ro/reversion_local.sql
A	docs/f2/net09-ro/rpc_heredadas_local.sql
A	docs/f2/propuestas-int-f03-7/CONTRATO.md
A	docs/f2/propuestas-int-f03-7/casos_prueba.sql
A	docs/f2/propuestas-int-f03-7/diseno_consultas.sql
A	docs/f2/propuestas-int-f03-7/experimental_local/ejecutar_desechable.ps1
A	docs/f2/propuestas-int-f03-7/experimental_local/prototipo.sql
A	docs/f2/propuestas-int-f03-7/experimental_local/pruebas.sql
A	docs/handoff/F2_GO_OPERATIVO.md
A	docs/handoff/F2_PERMISSIONS_RLS.md
A	docs/handoff/F2_SCALES.md
A	docs/handoff/F2_SHAREPOINT.md
A	docs/handoff/F2_WAREHOUSE_DISPATCH.md
A	docs/int04/INT04_A1_ROLLBACK_REVIEW.sql
A	docs/int04/INT04_A1_SCHEMA_ONLY_REVIEW.sql
A	docs/int04/INT04_A2_RBAC_PROVISION_REVIEW.sql
A	docs/int04/INT04_A2_RBAC_ROLLBACK_REVIEW.sql
A	docs/int04/INT04_PRIVATE_COMMANDS_REVIEW.sql
A	docs/int04/INT04_RELATIONAL_SCHEMA_REVIEW.sql
A	docs/int04b/DB02N_G1_FORWARD_RECONCILIATION_REVIEW.sql
A	docs/persist06/PERSIST06_CLOUD_AUTH_BRIDGE_CANDIDATE.sql
A	docs/persist06/PERSIST06_CLOUD_AUTH_SCOPE_CANDIDATE.sql
A	docs/persist06/PERSIST06_CLOUD_CAPABILITIES_CANDIDATE.sql
A	docs/persist06/PERSIST06_CLOUD_CONNECTION_CERTIFICATION.md
A	docs/persist06/PERSIST06_CLOUD_EVIDENCE_CANDIDATE.sql
A	docs/persist06/PERSIST06_CLOUD_INSTALLATION_GATES.md
A	docs/persist06/PERSIST06_CLOUD_READ_ROLES_CANDIDATE.sql
A	docs/persist06/PERSIST06_CLOUD_RO_ACTIVATION_CHECKLIST.md
A	docs/persist06/PERSIST06_CLOUD_SCHEMA_CANDIDATE.sql
A	docs/persist06/PERSIST06_CLOUD_SCHEMA_ROLLBACK_REVIEW.sql
A	docs/persist06/PERSIST06_CLOUD_WRITE_CORE_CANDIDATE.sql
A	docs/persist06/PERSIST06_CLOUD_WRITE_GATE_CANDIDATE.sql
A	docs/persist06/PERSIST06_DISPATCH_DISPOSABLE.sql
A	docs/persist06/PERSIST06_DISPATCH_READ_DISPOSABLE.sql
A	docs/persist06/PERSIST06_EVIDENCE_NETLIFY_QA.md
A	docs/persist06/PERSIST06_HOSTED_READ_GATE_DISPOSABLE.sql
A	docs/persist06/PERSIST06_IDENTITY_DISPOSABLE.sql
A	docs/persist06/PERSIST06_OPERATIONS_READ_DISPOSABLE.sql
A	docs/persist06/PERSIST06_RECEPTION_DISPOSABLE.sql
A	docs/persist06/PERSIST06_REPARTO_DISPOSABLE.sql
A	docs/persist06/PERSIST06_SECURITY_DISPOSABLE.sql
A	docs/persist06/persist06DriverTransaction.ts
A	docs/persist06/persist06Evidence.review.ts
A	docs/persist06/persist06HostedAuth.ts
A	docs/persist06/persist06HostedChannels.ts
A	docs/persist06/persist06HostedSqlPort.ts
A	docs/persist06/persist06HostedWriteSqlPort.ts
A	docs/persist06/persist06HttpBoundary.ts
A	docs/qa/README.md
```

### Otros frentes / revisión manual (78)

```text
A	.gitattributes
M	.gitignore
A	qa-persistence-cloud.html
A	qa-persistence.html
A	scripts/hostinger-config.mjs
A	scripts/package-hostinger.py
A	scripts/verify-hostinger-dist.mjs
A	scripts/verify-hostinger-env.mjs
M	src/App.tsx
M	src/components/layout/AppHeader.tsx
M	src/config/navigation.ts
M	src/config/roles.ts
M	src/features/auth/SupabaseAuthAdapter.ts
M	src/features/driverRepartoT2/DriverRepartoT2Page.tsx
M	src/features/driverRepartoT2/driverRepartoT2QaModel.ts
M	src/features/mileageFuel/AdminMileageFuelReportPage.tsx
M	src/features/mileageFuel/MileageFuelPage.tsx
A	src/features/mileageFuel/mileageFuelReportCsv.ts
M	src/features/routing/moduleRoutes.ts
A	src/features/warehouseT2/IntF035HmiContextQa.tsx
A	src/features/warehouseT2/IntF035PurchasesQa.tsx
A	src/features/warehouseT2/IntF035PurchasesTable.tsx
A	src/features/warehouseT2/IntF035RouteSyntheticBrowser.tsx
A	src/features/warehouseT2/P07ProductivePage.tsx
A	src/features/warehouseT2/P07ReadWorkspace.tsx
A	src/features/warehouseT2/P07T1ReadCandidate.tsx
M	src/features/warehouseT2/WarehouseT2DispatchSheet.tsx
M	src/features/warehouseT2/WarehouseT2MulticrateQa.tsx
M	src/features/warehouseT2/WarehouseT2PreviewPage.tsx
M	src/features/warehouseT2/WarehouseT2QaNumericTouchPad.tsx
A	src/features/warehouseT2/WarehouseT2R7Navigation.tsx
A	src/features/warehouseT2/WarehouseT2R7Presentation.tsx
M	src/features/warehouseT2/WarehouseT2ScheduledPurchasesQa.tsx
M	src/features/warehouseT2/WarehouseT2SharedDispatchBoard.tsx
M	src/features/warehouseT2/WarehouseT2WeighingFocus.css
M	src/features/warehouseT2/WarehouseT2WeighingHmi.tsx
A	src/features/warehouseT2/intF035MulticrateGate.ts
A	src/features/warehouseT2/intF035PurchaseTypes.ts
A	src/features/warehouseT2/intF035RouteBrowser.ts
A	src/features/warehouseT2/intF035RouteSynthetic.ts
A	src/features/warehouseT2/intF035Synthetic.ts
A	src/features/warehouseT2/intF035T1Read.ts
A	src/features/warehouseT2/operational/int04bSourceBindingGate.ts
A	src/features/warehouseT2/operational/t2DispatchBinding.ts
A	src/features/warehouseT2/operational/t2DispatchTransaction.ts
A	src/features/warehouseT2/operational/t2DomainContract.ts
A	src/features/warehouseT2/operational/t2InventoryContract.ts
A	src/features/warehouseT2/operational/t2PermissionsBoundary.ts
A	src/features/warehouseT2/operational/t2PersistentReceipt.ts
A	src/features/warehouseT2/operational/t2QaPersistence.ts
A	src/features/warehouseT2/operational/t2ReceptionPersistence.ts
A	src/features/warehouseT2/operational/t2RepartoTransaction.ts
M	src/features/warehouseT2/warehouseT2QaRegistrationModel.ts
A	src/features/warehouseT2/warehouseT2SalesOrderReplication.ts
M	src/lib/supabase.ts
M	src/qaDemo/style.css
A	src/qaPersistence/DispatchPersistencePanel.tsx
A	src/qaPersistence/EvidenceLocalReview.tsx
A	src/qaPersistence/OperationsPersistencePanel.tsx
A	src/qaPersistence/R7ConnectedSurface.tsx
A	src/qaPersistence/cloudFunctionalTransport.review.ts
A	src/qaPersistence/cloudMain.tsx
A	src/qaPersistence/cloudReadTransport.ts
A	src/qaPersistence/dispatchContract.ts
A	src/qaPersistence/dispatchController.ts
A	src/qaPersistence/evidenceLocalContract.ts
A	src/qaPersistence/main.tsx
A	src/qaPersistence/operationsContract.ts
A	src/qaPersistence/operationsController.ts
A	src/qaPersistence/r7Connected.css
M	src/types/auth.ts
A	supabase/functions/_shared/persist06EdgeRuntime.review.ts
A	supabase/functions/_shared/persist06HostedSqlTransport.review.ts
A	supabase/functions/_shared/warehouseT2SharePointDelta.ts
A	supabase/functions/t2-inventory-pilot/handler.ts
A	supabase/functions/t2-inventory-pilot/handler_test.ts
A	supabase/functions/t2-inventory-pilot/index.ts
A	supabase/functions/t2-permissions/index.ts
```

## Data → NET-09: 106 rutas

`55aea0dcd5d8784455a7cafaf1237f998b8be01e` → `912a1a33f3093d9519d8604487a06fc5cb768fff`

### Migraciones y persistencia (1)

```text
A	supabase/migrations/20261128194132_net09_ro_f3d_candidate.sql
```

### Data / PERSIST-07 (33)

```text
D	.github/workflows/net09-persist07-integrated-offline.yml
M	docs/persist07/PERSIST07_SALES_ORDER_REPLICATION_CONTRACT.md
D	docs/persist07/integration_review/20261126205235_persist07_sales_order_replica.sql
D	docs/persist07/integration_review/FRESHNESS_SERVER_DISPOSABLE.sql
D	docs/persist07/integration_review/INTEGRATED_REVIEW_20261128.md
D	docs/persist07/integration_review/SERVER_FRESHNESS_WORKER_CONTRACT.md
D	docs/persist07/integration_review/WORKER_CONTROL_EMERGENCY_STOP_CANDIDATE.sql
D	docs/persist07/integration_review/WORKER_CONTROL_ENABLE_CANDIDATE.sql
D	docs/persist07/integration_review/WORKER_CONTROL_INSTALL_CANDIDATE.sql
D	docs/persist07/integration_review/WORKER_RECOVERY_DISPOSABLE.sql
D	docs/persist07/integration_review/WORKER_RECOVERY_INSTALL_CANDIDATE.sql
D	docs/persist07/integration_review/freshness_server_candidate.sql
D	docs/persist07/integration_review/hosted_migration_versions_20261128.txt
D	docs/persist07/integration_review/hosted_migration_versions_after_control_20261128.txt
D	docs/persist07/integration_review/hosted_migration_versions_after_install_20261128.txt
D	docs/persist07/integration_review/release_candidate/20261126205235_persist07_sales_order_replica.sql
D	scripts/qa/persist07GraphWorkerIntegration.qa.mjs
D	scripts/qa/persist07InstallPostflight.disposable.sql
D	scripts/qa/persist07SalesFreshness.qa.mjs
D	scripts/qa/persist07SalesOrderReplicaMigration.qa.mjs
D	scripts/qa/persist07SalesOrderReplicaMigrationBootstrap.disposable.sql
D	scripts/qa/persist07SalesWorker.review.qa.mjs
D	scripts/qa/persist07ServerFreshness.disposable.sql
D	scripts/qa/persist07WorkerControl.disposable.sql
D	scripts/qa/persist07WorkerHttp.review.test.ts
D	scripts/qa/persist07WorkerRecovery.disposable.sql
D	src/features/warehouseT2/persist07SalesFreshness.mjs
D	supabase/functions/_shared/persist07SalesGraphPage.review.mjs
D	supabase/functions/_shared/persist07SalesWorker.review.mjs
D	supabase/functions/_shared/persist07SalesWorkerHttp.review.ts
D	supabase/functions/_shared/persist07SalesWorkerRpc.review.mjs
D	supabase/functions/persist07-graph-delta-probe/index.ts
D	supabase/functions/persist07-sales-worker/index.ts
```

### Infraestructura y dependencias (1)

```text
M	vite.t1-local.config.ts
```

### Herramientas operativas (5)

```text
A	docs/f2/net09-ro/F5C_BUILD_LOCAL.ps1
A	docs/f2/net09-ro/F5C_CONCESION_OPERADOR.ps1
A	docs/f2/net09-ro/F5C_PREPARAR_DRAFT.ps1
A	scripts/ops/net09F5cProfile.mjs
A	scripts/ops/net09F5cScan.mjs
```

### Pruebas y CI (29)

```text
A	.github/workflows/net09-f3c3-mileage.yml
A	.github/workflows/net09-f3c3e-inventory.yml
A	.github/workflows/net09-f3c3e-r2-pg17.yml
A	.github/workflows/net09-f3c4-history.yml
A	.github/workflows/net09-f3c4-preflight-gate.yml
A	.github/workflows/net09-f3d-pg17.yml
A	.github/workflows/net09-f5a-frontend.yml
A	docs/f2/net09-ro/ejecutar_f3c3_fixture.ps1
A	docs/f2/net09-ro/ejecutar_f3c3_t2_fixture.ps1
A	docs/f2/net09-ro/f3c3_file_assets_fixture.sql
A	docs/f2/net09-ro/f3c3_t2_fixture.sql
A	scripts/qa/net09-f5a-vite.config.ts
A	scripts/qa/net09F3c3eEdge.cjs
A	scripts/qa/net09F3c3eInventory.qa.mjs
A	scripts/qa/net09F3c3eP06.ts
A	scripts/qa/net09F3c3eP06Fixture.cjs
A	scripts/qa/net09F3c3ePilot.cjs
A	scripts/qa/net09F3dDifferential.qa.mjs
A	scripts/qa/net09F3dEdgeOffline.qa.cjs
A	scripts/qa/net09F3dServices.qa.mjs
A	scripts/qa/net09F5aBrowser.qa.mjs
A	scripts/qa/net09F5aBundleCheck.mjs
A	scripts/qa/net09F5aIndividual.qa.mjs
A	scripts/qa/net09F5aInstallCut.mjs
A	scripts/qa/net09F5cProfileOffline.qa.mjs
A	scripts/qa/net09MigrationHistory.qa.mjs
A	scripts/qa/net09MileageStorage.qa.mjs
A	scripts/qa/net09PreflightGate.qa.mjs
A	scripts/qa/net09R2Pg17.qa.cjs
```

### Documentación (36)

```text
M	docs/HANDOFF.md
M	docs/PROJECT_STATUS.md
M	docs/ROADMAP.md
M	docs/f2/INT_F03_7_NET09_RO.md
A	docs/f2/net09-ro/F3C3_EDGE_PAQUETES.txt
A	docs/f2/net09-ro/F3C3_EDGE_SHA256.txt
M	docs/f2/net09-ro/F3C_D2_PENDIENTE.md
M	docs/f2/net09-ro/F3C_EDGE_ALCANCE.md
A	docs/f2/net09-ro/F3C_PREFLIGHT_POSTFLIGHT.md
A	docs/f2/net09-ro/F3D1_SOLICITUD_D2.md
A	docs/f2/net09-ro/F5A_MANIFIESTO_CORTE.txt
A	docs/f2/net09-ro/F5A_PAQUETE_OPERATIVO.md
A	docs/f2/net09-ro/F5B_ADVISORS_BASELINE_SANITIZED.json
A	docs/f2/net09-ro/F5B_COLUMNAS_ADVISORS_SELECT.sql
A	docs/f2/net09-ro/F5B_CONEXION_Y_RIESGO.md
A	docs/f2/net09-ro/F5B_DIAGNOSTICO_SELECT.sql
A	docs/f2/net09-ro/F5B_DRY_RUN_PREPARADO.ps1
A	docs/f2/net09-ro/F5B_INSTALAR_OPERADOR.ps1
A	docs/f2/net09-ro/F5B_POSTFLIGHT_COMPLEMENTO_SELECT.sql
A	docs/f2/net09-ro/F5B_PRUEBA_MIGRADOR.ps1
A	docs/f2/net09-ro/F5B_REVISION_MANUAL.md
A	docs/f2/net09-ro/F5B_REVISION_MANUAL_SELECT.sql
A	docs/f2/net09-ro/F5C_F6_OPERACION_PREPARADA.md
A	docs/f2/net09-ro/F6_GUION_CERTIFICACION.md
A	docs/f2/net09-ro/ejecutar_f3c3e_privado_pg17.ps1
A	docs/f2/net09-ro/f5a_concesion_plantilla.sql
A	docs/f2/net09-ro/f5a_revocacion_plantilla.sql
A	docs/f2/net09-ro/inventario_solo_lectura.sql
A	docs/f2/net09-ro/migracion_revision/20261128194132_net09_ro_f3d_candidate.sql
M	docs/f2/net09-ro/migracion_revision/SHA256SUMS.txt
A	docs/f2/net09-ro/netlify.conectado.propuesta.toml
A	docs/f2/net09-ro/postflight_f3d_gate_solo_lectura.sql
A	docs/f2/net09-ro/postflight_solo_lectura.sql
A	docs/f2/net09-ro/preflight_f3d_gate_solo_lectura.sql
A	docs/f2/net09-ro/preflight_gate_solo_lectura.sql
A	docs/f2/net09-ro/preflight_hashes_solo_lectura.sql
```

### Otros frentes / revisión manual (1)

```text
A	.gitattributes
```

## NET-09 → operativa: 19 rutas

`912a1a33f3093d9519d8604487a06fc5cb768fff` → `6769d602ae73d5b2ac4fbe7698279265f7881855`

### Herramientas operativas (9)

```text
A	docs/f2/net09-ro/F5C_COMPROBAR_ASOCIACIONES.ps1
A	docs/f2/net09-ro/F5C_REVISAR_BUYER.ps1
A	docs/f2/net09-ro/F6_RESOLVER_CASOS_PRIVADO.ps1
A	docs/f2/net09-ro/F6_VERIFICAR_CIERRE_PRIVADO.ps1
A	scripts/ops/net09CambioAdmin.mjs
A	scripts/ops/net09ConfirmarCorreo.mjs
M	scripts/ops/net09F5cProfile.mjs
A	scripts/ops/net09F6Denegacion.mjs
A	scripts/ops/net09F6DesactivarViewer.mjs
```

### Pruebas y CI (7)

```text
A	scripts/qa/net09CambioAdminOffline.qa.mjs
A	scripts/qa/net09ConfirmarCorreoOffline.qa.mjs
A	scripts/qa/net09ConfirmarCorreoSdkOffline.qa.mjs
M	scripts/qa/net09F5cProfileOffline.qa.mjs
A	scripts/qa/net09F5cProfileTerminalSynthetic.qa.mjs
A	scripts/qa/net09F6DenegacionOffline.qa.mjs
A	scripts/qa/net09F6DesactivarViewerOffline.qa.mjs
```

### Documentación (3)

```text
A	docs/f2/net09-ro/F5C_CAMBIO_ADMIN_OPERADOR.md
M	docs/f2/net09-ro/F5C_F6_OPERACION_PREPARADA.md
A	docs/f2/net09-ro/F6_VENTANA_OPERADOR_20261129.md
```

## Commits exclusivos Data y NET-09

`git log --left-right --cherry-pick --oneline 55aea0dcd5d8784455a7cafaf1237f998b8be01e...912a1a33f3093d9519d8604487a06fc5cb768fff`. `<` Data, `>` NET-09; el filtro omite parches equivalentes.

```text
> 912a1a3 Prepare isolated NET09 draft and record Netlify controls
> 338b6b7 Record preview visibility and publication controls
> 1158a74 Record Netlify site and preview verification status
> bfcbb98 Prepare NET09 F5C operator flow and existing staging
> c571fa0 Record installed NET09 migration and prepare F5C F6
> b7001eb Prepare NET09 operator installation and postflight
> c704ff7 docs: close NET09 F5B material review for dry run
> 0c9d251 Classify NET09 preflight advisor baseline
> 0396fd0 Reconcile NET09 F5B manual review evidence
> 9e3384c Prepare NET09 F5B manual security review
> 856754a Record F5B migration list and prepare dry run
> 3bd620a Record F5B installer gate and prepare secure CLI check
> f7175a0 Document NET09 F5B session access and recovery risk
> 2572ad9 Record NET09 F5B read-only access and prerequisites
> 6b3ea82 Record NET09 F5A frontend verification
> f70416f Fix F5A isolated build inventory on clean runners
> 8e514b5 Prepare NET09 F5A installation and isolated frontend
> 7ee8a9d Close NET09 F3D hosted evidence and prepare D2
> e2b1aa5 Record F3D differential certification
> f1c8952 Fix F3D workflow runner context
> afef013 Certify NET09 reconciliation with PERSIST07 history
> e69e39f test(net09): close focused private edge certification
< 55aea0d docs(db): reconcile closed emergency worker gate with hosted history
< a425d23 docs: record closed worker control candidates and credential custody requirements
< b0821e9 ci: certify worker activation and emergency stop in disposable managed postgres
< 99bf307 test: verify private worker control table and closed effective privileges
< 1ed6823 review: prepare WORKER_CONTROL_EMERGENCY_STOP_CANDIDATE.sql without hosted changes
< 91f8f1a review: prepare WORKER_CONTROL_ENABLE_CANDIDATE.sql without hosted changes
< d3b8129 review: prepare WORKER_CONTROL_INSTALL_CANDIDATE.sql without hosted changes
< c722aa7 docs: record productive disabled worker smoke evidence
< fb99dbc docs: record controlled worker deployment and verified closed ingestion postflight
< 5ddc3ec docs: record worker transport preparation and closed activation gates
< 4574a16 ci: certify productive worker HTTP transport offline without credentials
< 03a144d test: certify disabled worker and bounded productive transport with mocked HTTP
< a7103fc fix(review): accept equivalent encoded Graph site path without changing opaque cursor
< f4b0941 fix(review): accept equivalent encoded Graph site path without changing opaque cursor
< b63188f review: wire disabled-by-default worker entrypoint
< 1b22a80 review: isolate testable worker transport with bounded request and RPC timeouts
< 3b7d250 review: prepare gated productive sales worker HTTP transport
< cc7dcb4 docs(db): reconcile installed PERSIST07 migration and record closed production postflight
< 9dd577a docs: record eight-job certification and atomic release preflight
< b1f5086 ci: certify exact atomic closed release in fresh managed postgres database
< 9f50c0c review: assemble atomic closed PERSIST07 installation using reserved migration version
< d34452f fix(ci): revoke disposable private ingestion under writer ownership in both chain orders
< 9ae0d18 fix: revoke private ingestion as function owner before relinquishing SET ROLE
< 31e5385 docs: record closed installation candidate and hosted preflight limitations
< 95e952e test: assert 12 protected tables and closed ingestion after install
< e8bf418 ci: compare exact hosted history and certify closed installation candidate
< 84dc8a4 review: prepare additive managed-role recovery SQL with ingestion closed
< 14d821f review: capture exact hosted migration versions for reconciliation
< 4e696fc docs: certify productive Graph Delta probe evidence and close connectivity milestone
< 4084968 docs: record bounded productive Delta probe and deployment gate
< 94a86fe review: prepare administrator-only productive Graph Delta probe
< 0cb12ba docs: record successful productive SharePoint GET and partial mapping findings
< 3338b58 docs: record productive Entra application identity evidence
< 6777b60 docs: close offline Graph increment and record productive preflight
> e637513 test(net09): exercise pg17 r2 gates and preflight stop
< 2141f6f fix(ci): match expiry test closing dollar delimiter
< 2acf33c fix(ci): repair malformed dollar quoting in worker expiry regression
< 5fb6e73 docs: record Graph integration candidate, certification gaps and productive gates
< 78213fb ci: test worker fencing across independent PostgreSQL sessions
< 34a7a2c test: deny direct ingestion and require manual rebaseline after expiration
< 9413d1c ci: certify Graph and worker adapter integration offline
< a099161 test: integrate graph page, RPC adapter and durable replay contract
< 9b7cc22 review: restrict direct ingestion RPC bypass in worker candidate
< 998b0c4 review: stop and record expired cursor without auto-rebaseline
< 1d6d140 review: expose fenced expired-cursor handling
< cd3e8d7 review: persist expired Graph cursor and invalidate readiness
< ab80aa2 review: add bounded Graph page transport and SQL projection
< 18def86 docs: record productive target strategy and recovery adapter gates
< b9292f2 ci: exercise durable worker recovery in both integrated install orders
< c853225 test: durable recovery, fencing, replay and scope separation in PostgreSQL
< 37befee review: require committed receipt before clearing recovery journal
< 87538ca review: connect worker ports to fenced recovery RPC
< 2774d1b review: durable worker journal and fenced recovery RPC
> ec2b51f docs(net09): record focused edge certification limits
< c796f29 docs: record server freshness and worker review scope and remaining gates
< 6339c0f ci: exercise server freshness in both sales install orders and worker contract
< bab0721 review: temporary schema privilege for owned function replacement
< 774d733 test: assert database freshness guard and QA isolation
< 452ea44 test: worker replay, concurrent lease and environment isolation
< 90022df review: add incremental worker orchestration with durable replay contract
< 84840a7 review: fail closed on stale transaction snapshots
< ea8cbb5 review: prepare transactional QA freshness guard at shared command boundary
> e2671e6 test(net09): extend edge gates and fix pg17 fingerprint
< 19da8af docs: define transactional enforcement and fenced worker recovery gates
< 8e4a270 review: add private transactional freshness assertion without grants
> 00e77e9 test(net09): exercise pilot and read-only P06 bundle
> 66a2a29 test(net09): exercise edge authorization and pg17 inventories
< 9e23af8 docs: checkpoint freshness policy and pending server enforcement
< 68ddfae ci: add isolated sales freshness regression job
< b786362 test: cover replica freshness boundaries and fail-closed contexts
< 15453bc feat: define fail-closed sales replica freshness policy
< e6f77a8 ci: certify staged integrated candidates in disposable environments
< 62d11ea review: preserve certified PERSIST-07 offline fixture
< 443e3c7 review: preserve certified PERSIST-07 offline fixture
< aaf1f75 docs: record SharePoint freshness decisions and integrated offline gates
< a850773 review: stage exact PERSIST-07 migration outside automatic installation
> da2d03d docs(net09): record storage and migration history evidence
> dfa8bdc test(net09): verify disposable migration history
> 7b55e01 test(net09): prepare focused mileage storage certification
```
