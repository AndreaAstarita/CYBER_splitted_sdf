/**
 * @NApiVersion 2.0
 * @NScriptType UserEventScript
 */
define(['N/log'],
    /**
     * @param {log} log
     */
    function (log) {
        /**
         * Defines the function definition that is executed before record is loaded.
         * @param {Object} scriptContext
         * @param {Record} scriptContext.newRecord - New record
         * @param {string} scriptContext.type - Trigger type; use values from the context.UserEventType enum
         * @param {Form} scriptContext.form - Current form
         * @param {ServletRequest} scriptContext.request - HTTP request information sent from the browser for a client action only.
         * @since 2015.2
         */
        function beforeLoad(context) {
            var form = context.form;
            var field = form.getField({ id: 'custbody_nexil_fattura_proforma' });
            log.debug('Field', field);
            log.debug('Field Type', field.type);

            var options = field.options || [];
            log.debug('Options', options);
            // Log the options
            options.forEach(function (opt) {
                log.debug('Option', 'ID: ' + opt.value + ', Label: ' + opt.text);
            });
            log.debug('Field ID', field.id);
        }

        /**
         * Defines the function definition that is executed before record is submitted.
         * @param {Object} scriptContext
         * @param {Record} scriptContext.newRecord - New record
         * @param {Record} scriptContext.oldRecord - Old record
         * @param {string} scriptContext.type - Trigger type; use values from the context.UserEventType enum
         * @since 2015.2
         */
        function beforeSubmit(scriptContext) {
            var proformaValues = scriptContext.newRecord.getValue({
                fieldId: 'custbody_nexil_fattura_proforma'
            });
            log.debug('Proforma Values', proformaValues);
        }

        /**
         * Defines the function definition that is executed after record is submitted.
         * @param {Object} scriptContext
         * @param {Record} scriptContext.newRecord - New record
         * @param {Record} scriptContext.oldRecord - Old record
         * @param {string} scriptContext.type - Trigger type; use values from the context.UserEventType enum
         * @since 2015.2
         */
        function afterSubmit(scriptContext) {

        }

        return {
            beforeLoad: beforeLoad,
            beforeSubmit: beforeSubmit,
            afterSubmit: afterSubmit
        };
    });
