# AVZ-INT-PREFLIGHT · manifiesto SQL canónico

Estado: **NO-GO**. No instala ni autoriza intervención. Los hashes corresponden a los bytes de los blobs Git, no a archivos del worktree convertidos por Windows.

SHA integrado verificado: `fef4cd601e994071508950569f8954a81819ad48` (rama `claude/avz-gui-01-02-20261221`, incluye `b0b173b`). Respecto de AVZ-INT-04 (`010104a`) cambian tres archivos (`20261219000000` reversión, `20261222235000` instalación y `20261222240000` ambos) y se añade `20261222236000`. Los commits posteriores que solo cambien documentación no alteran estos blobs.

El orden de la tabla es el orden de instalación; revertir en orden inverso sin forzar guardas ni borrar historia. Usar `scripts/ops/f2DesInstall.mjs`: ante un fallo revierte lo aplicado y cierra la ventana (`20261219000000` la abre, `20261222240000` la cierra). `20261222236000` puede aplicarse solo sobre lo ya instalado. `20261222200000` es requisito funcional confirmado, no una activación autorizada. Todos se aplican con el rol `postgres` del destino.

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
| 20261222236000_f2_eval_conflict_status | dcc184aeab1c25842a612b985df2f2cf8c2ded09b4044ef0ec3ca4906df01fa9 | a3021304fd0e2668f87b76bcb309d30a38a0e467086aeaedfd97481591039c44 |
| 20261222240000_f2_des_hosted_access | 8f6746157a66c33b3c93e0c6ffe36d3f2646f59a62dd4a52f3b3ea6350ae79e9 | 3f3022d611b89c1389b94bba42c919e92500c7fe2aa7a7aadc801e6b391d4f23 |

La discrepancia reportada por Claude corresponde a `20261222190000_f2_des_synthetic_ordinary.rollback.sql`: el blob en `93eec3d` y en `7a097d2` es idéntico (`c39f288cd77796046283e8b909c072cf2a9f6e516f9ae2fb965fe1b0da443255`). La copia mutable exacta observada entonces ya no está disponible para reconstruir su diferencia. En los demás archivos se observaron conversiones CRLF/LF que alteran SHA-256 sin alterar el SQL. En el árbol SQL de este manifiesto el rollback cambió deliberadamente para proteger las dependencias nuevas; el valor de la tabla es el que corresponde a este candidato, no el blob anterior.

Ensayado en `supabase/postgres:17.6.1.147` (PostgreSQL 17.6, la versión del destino) con `postgres` sin superusuario y datos sintéticos (`tests/f56a1/f2_des_hosted_topology.mjs`). El destino real no se ha ensayado: revalidar propietarios, RLS de `sites`/`site_users` y huellas en la ventana coordinada.
