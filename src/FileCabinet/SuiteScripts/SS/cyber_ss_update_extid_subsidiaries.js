/**
 * @NApiVersion 2.0
 * @NScriptType ScheduledScript
 */
define(['N/log', 'N/record'],
    /**
     * @param {log} log
     * @param {record} record
     */
    function (log, record) {
        /**
         * Defines the Scheduled script trigger point.
         * @param {Object} scriptContext
         * @param {string} scriptContext.type - Script execution context. Use values from the scriptContext.InvocationType enum.
         * @since 2015.2
         */
        function execute(scriptContext) {
            var sub1 = record.load({ type: "subsidiary", id: 5 })
            sub1.setValue({ fieldId: "externalid", value: "Cyber Guru España" })
            sub1.save()
            var sub2 = record.load({ type: "subsidiary", id: 2 })
            sub2.setValue({ fieldId: "externalid", value: "Cyber Guru SpA" })
            sub2.save()
            var sub3 = record.load({ type: "subsidiary", id: 4 })
            sub3.setValue({ fieldId: "externalid", value: "SAS Mantra" })
            sub3.save()
        }

        return {
            execute: execute
        };
    });
