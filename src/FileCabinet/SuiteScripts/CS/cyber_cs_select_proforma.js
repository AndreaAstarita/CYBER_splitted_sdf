/**
 * @NApiVersion 2.1
 * @NScriptType ClientScript
 */
define(["N/currentRecord","N/currency", "N/search","N/log"], function (currentRecord,currency, search,log) {
    
    function pageInit(context) {
        var rec = currentRecord.get();
        var multiSelectValues = rec.getValue({
            fieldId: 'custbody_nexil_fattura_proforma'
        });
        // multiSelectValues è un array
        log.debug('Valori Multi-Select:', multiSelectValues);
    }
    return {
        pageInit: pageInit
    };
});
