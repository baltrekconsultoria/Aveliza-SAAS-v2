# AVZ-ENTREGA-02 · manifiesto SQL canónico

Estado: **preparado, no instalado**. SHA de código `16a202b` (rama `claude/avz-rut-02-integrado-20261222`). Huellas de los blobs Git; el paquete `F2-LIVE-VERCEL/entrega02-16a202b/sql` contiene esos mismos bytes y el instalador.

**Solo se aplica lo que figura aquí**, en este orden y con el rol `postgres`; cualquier otro archivo de `supabase/candidates` queda excluido. `20261222236000` **no** está en la cadena (ya está aplicado en el destino): lo sustituye `20261222236100`, que corrige solo las funciones DES nuevas y aborta si el guardado de sesión cambiara. `supabase/proposals/` no se instala. Dos cadenas: DES (`f2DesInstall.mjs`) y reparto (`--rut`), cada una revierte lo que aplicó si falla. El instalador abre y cierra la ventana DES (`20261219000000` / `20261222240000`).

| Candidato | SHA-256 instalación (blob Git) | SHA-256 reversión (blob Git) |
|---|---|---|
| 20261219000000_f2_des_hosted_install_window | b9189c662599f39a9ff7fa6794803b96bd8effdd8f07ae4f63b8ba7c06c654fa | c843fc4a6e80d8f884c86e7327d46026a898e61e70c46ea811c37b545f80df7d |
| 20261219100000_f2_evaluation_confirmed_capture | fc43ca50401c9b28e5233eda91ef999f4494872c390d3f254a7c7f902fac5a7a | 55ba474b6a92b23cf1d11684e2bc000838b69bd88918dd9346e0e32ae8e9288a |
| 20261221100000_f2_site_capture_lock | d0beac3ad8add3510864d8e8c539c6aea7e67663a69b87b307352155ed2fc465 | 1136ac42d2529ac847ad99223bbdfcd55e26d019976461278c30a82f62ea5e26 |
| 20261221110000_f2_independent_masters | 6fc1153a0f056eb2d9073bcb181e0b966943716759b49fd5f6fe4e0835b31642 | 15c751cc85fa13f6d40cfb68b6b670147720e539fde2bd60db2d6868398971b3 |
| 20261222130000_f2_des_load_close | cf65902264498654db4ed03ce90be4d10ef45100750081073f83a39dd40a75ac | c6224c20f61bdddfa11d47ca5926a2dfeaa23d7926c3e25ba461c1949fd97661 |
| 20261222140000_f2_des_differences | 4140679f623ea52ca8e6cb7b77cfe09abc3df3531f18b5a57ecf919358f53b7b | 9ee0e36d0b9f0b7bba8b2b17280ebd34d18875f4d7f61bb9a44d5c66194f98a0 |
| 20261222120000_f2_des_ticket_identity | 64937dddd7aa60fb89609dc0d361b3ab715ce9f8142092ad9d9e177940fa9d21 | 027eabea758a2fc12d642c9f17333f5893f196194fab4ba2095d1d8a9ab8f612 |
| 20261222150000_f2_des_ticket_exit | ce0a7fd88c6959bf7a7af8b0b92f60e99e63b7d7032adc01c55d02a4b773bddb | 1bbc3de7adecd831436f9735156ac729095e8e931dcd97f9d14dcee5896675b5 |
| 20261222160000_f2_des_synthetic_availability | 1d8dea66af20602e61e58d91ea1ad28848867295762b557c4d2a81018b214b22 | 90a1461237bca1c1b4e8e4cb85f7a458bb8ad98833390644f20d191519804278 |
| 20261222170000_f2_des_synthetic_consumption | 3e415cad5d1edee1668d0705c55a96757e4fa66c1b6fd545e8dae90eef9a4bc8 | 6e6ac3259882f7421bb35749d5d50ff8527d45012b0ba78bc0adb050c042ba2d |
| 20261222180000_f2_des_ticket_modules_read | 268720380924229949e1319bd20a4a33179031b3dc8f68c87750d3824861925a | 14d32f2c550f97b2f3563d9385b425edfb222b59d1ace0ca74c607a1cf62e5be |
| 20261222190000_f2_des_synthetic_ordinary | afb7c0dd543e4ad1f60907d28cdd8df660a9a16ed62a92538c568f37e7cc681d | 9a48e0d095858baf27fec968f4868b572db3b8d88c282a17d7ffd0b5bb9b9c7d |
| 20261222200000_f2_des_ticket_coverage_proposal | 57b492b1666e213093f169d489024c5c527c6fae5779141477b7d67c892733c6 | 7c971e43dedf4278de6ed6c13dcf6039d73c8831944290d6fa55981e901d296f |
| 20261222210000_f2_des_synthetic_bindings_read | 8f037d11811c224ac6c78406be0ccbb846df060e3ed3a0e1005ce40d5b4bf3c2 | cd187cfbaa44cabd6ae6bbd19ad6de13e28e873b5257025f9e89662075c6510a |
| 20261222220000_f2_des_closed_ticket_lists | aa1d830088511c5e908bc6fd0338bc78d02bb9cb517b47a38e25dff88c5f1d9c | 53bab6559e39a260fe24fb48d7987db7dba60aa7c82ea13802902bb76866e18e |
| 20261222230000_f2_des_ticket_source_guard | 7ecd3cceb0b00c91be988e287b029fff913407e710186f9beddf1a1147e7bf36 | aa99a7c97135fc6c1267319b86243f4bb5b35487aa35005e73dc2f9e475f4a4f |
| 20261222235000_f2_des_synthetic_commitments | e04b971c736c06e5f67cf40eb0921d2b99988c7f957a1affd1a90ef5556a015d | 48eb65f1a1bf579bcb2fd641c5486e246b7085ba00ae4748fec918b2fb915084 |
| 20261222236100_f2_des_new_conflict_status | 48e73395fadd949dce6216bfeef0f391e5ff4eba24c35e94c69dcee8509a6878 | bc034b76da888a1b9882b63a4cfc82f1d3030ddfa2430f7aac8fe943255a3391 |
| 20261222240000_f2_des_hosted_access | 8f6746157a66c33b3c93e0c6ffe36d3f2646f59a62dd4a52f3b3ea6350ae79e9 | 3f3022d611b89c1389b94bba42c919e92500c7fe2aa7a7aadc801e6b391d4f23 |
| 20261223000000_f2_rut_driver_links | b522d0878a49118fa543c8262ef268b47a5d933bc986dab295b5b7ef1265eb9c | 87e9b812ea7eb94575bde0b8b5939b89b1fc9f0f6f7cd2ebb09866072128ec48 |
| 20261223010000_f2_rut_route.preliminary | bed6f01cfed494f4c9b93093f73c1c3feb33b5fdd8fa163ac9b249f03e2f48fb | c5c57e62f169f74d27a0dd95bc53d466de064347b6ed9e8ff1cd024acb0981ef |
| 20261223020000_f2_rut_order_stops | 60d27772b2ea653ef14937cfc48789fa1ed07db8b1157df804a27c7b98cf9a62 | 02606ad9709b6f744779012aaf7bfc528834468e84880383a1e9ed33783ad1f6 |
| 20261223030000_f2_rut_photos | bad508c58904c5ce9acc24c350584a1d6501c6c6d6437871c21b392e341321f6 | 48fdee63ce8074c76cdd8b58c29f13b90e75cd63a41013c0bb66a5a373b69cbe |
| 20261223040000_f2_rut_delivery.partial | 33779151196bba96b4784ff065a8685790c6531ef8d92f0644bb3313f338b8df | d9efbced07abdfddb007cee38f1d98f5d13483ccafc4c3b0571f22a5d9911910 |
| 20261223050000_f2_rut_closure.partial | 974903da5aa0b9832245008e71cfd0c57eeaf92865b9f913c00cdf3c19d2914d | 11f9dc67477ec5da217c82bff3f0dcfe8cfcafb517cc24938cfd71e16eef4bb4 |
| 20261223060000_f2_rut_cancellation.closed | 240078b59ffe0d629810c935f15c6815dc9517f1776248c20a87c76bc67570fc | bc218415b65b275f9f1d03b152efb9a689055e151de2a85a7fca33e3dfc0660b |
| 20261223070000_f2_rut_qa_availability | 46a6c2e1f928fdd042ab0e399b1bdd4fb6b8c88a52e94ebdc93e21dc6c63fcfd | 7638861f8d499500c4890fb94bcb29b641e53b8c91918395fba1aed3fc16dd99 |
| 20261223080000_f2_rut_close_guard | 4133a973418bce220b3605858b88e8096546f49fa97e7bdb5a29602b9929b2c2 | e78769c125e08b98d9813533fc749a81a7dcc868e5fb3a124f46ec7653d4fdc6 |
| 20261223090000_f2_rut_unattended | 0a9ef2d5a4d9b623b2c0b83ec379d28403a8fa99d57d50b01b63cb8cdf4d0438 | a5ba85cfa3285528176487506f1fd5df161991f36cc89eff3a6d8b0600c894b9 |

Ensayado en `supabase/postgres:17.6.1.147` local con datos sintéticos, incluida la reversión y reinstalación de `236100`, `070000`, `080000` y `090000` (su reversión se niega si ya hay paradas registradas). El destino real no se ha ensayado: revalidar propietarios, RLS de `sites`/`site_users` y huellas en la ventana. Las huellas del manifiesto anterior (AVZ-INT-PREFLIGHT) quedan sustituidas; está en el historial de Git.

`MANIFEST.sha256` del paquete: `6a0d8ed4f8a64c22539b7c80f717d7b4a09c75363ae76413353e7a5a4e0a4b44`. El paquete `entrega02-ac98dcb` queda sustituido: no instalarlo ni publicarlo.
