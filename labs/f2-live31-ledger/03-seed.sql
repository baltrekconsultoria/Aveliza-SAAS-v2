\set ON_ERROR_STOP on
INSERT INTO f31_ledger.day_lock VALUES ('2030-01-01'),('2030-01-02');
INSERT INTO f31_ledger.demand VALUES ('d1','v1','male','JABAS',30);
INSERT INTO f31_ledger.demand VALUES ('d2','v1','male','JABAS',30);
INSERT INTO f31_ledger.resource VALUES ('r1','source-1','male','JABAS',25);
INSERT INTO f31_ledger.resource_ledger VALUES ('r1',0);
