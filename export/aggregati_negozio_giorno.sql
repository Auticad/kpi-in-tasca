-- Aggregati per negozio e giorno da retail-analytics (dati sintetici, importi al netto di IVA).
-- Una riga = un negozio in un giorno. Servono 3 KPI: vendite, scontrino medio (vendite / scontrini)
-- e UPT (pezzi / scontrini). @giorni viene impostata da esporta.ps1 prima di questa query.
SELECT t.business_date            AS data,
       s.code                     AS negozio_codice,
       s.name                     AS negozio_nome,
       s.city                     AS citta,
       s.channel                  AS canale,
       COUNT(*)                   AS scontrini,
       SUM(t.units)               AS pezzi,
       ROUND(SUM(t.total_amount), 2) AS vendite
FROM sales_transaction t
JOIN store s ON s.id = t.store_id
WHERE t.status = 'COMPLETED'
  AND t.business_date > CURDATE() - INTERVAL @giorni DAY
  AND t.business_date <= CURDATE()
GROUP BY t.business_date, s.code, s.name, s.city, s.channel
ORDER BY t.business_date, s.code;
