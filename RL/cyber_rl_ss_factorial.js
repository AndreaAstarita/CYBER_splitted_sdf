/**
 * @NApiVersion 2.1
 * @NScriptType Restlet
 */

define(['N/log', 'N/record', 'N/recordContext', 'N/search', "N/task", "N/runtime", "./../MODULES/SS_MODULE_V5"],
    /**
   * @param{log} log
   * @param{record} record
   * @param{recordContext} recordContext
   * @param{search} search
   * @param{task} task
   * @param{runtime} runtime
   */
    (log, record, recordContext, search, task, runtime, SS_MODULE) => {
        /**
         * Defines the function that is executed when a GET request is sent to a RESTlet.
         * @param {Object} requestParams - Parameters from HTTP request URL; parameters passed as an Object (for all supported
         *     content types)
         * @returns {string | Object} HTTP response body; returns a string when request Content-Type is 'text/plain'; returns an
         *     Object when request Content-Type is 'application/json' or 'application/xml'
         * @since 2015.2
         */
        const get = (requestParams) => { }


        /**
         * Defines the function that is executed when a PUT request is sent to a RESTlet.
         * @param {string | Object} requestBody - The HTTP request body; request body are passed as a string when request
         *     Content-Type is 'text/plain' or parsed into an Object when request Content-Type is 'application/json' (in which case
         *     the body must be a valid JSON)
         * @returns {string | Object} HTTP response body; returns a string when request Content-Type is 'text/plain'; returns an
         *     Object when request Content-Type is 'application/json' or 'application/xml'
         * @since 2015.2
         */
        const put = (requestBody) => { }

        /**
         * Defines the function that is executed when a POST request is sent to a RESTlet.
         * @param {string | Object} requestBody - The HTTP request body; request body is passed as a string when request
         *     Content-Type is 'text/plain' or parsed into an Object when request Content-Type is 'application/json' (in which case
         *     the body must be a valid JSON)
         * @returns {string | Object} HTTP response body; returns a string when request Content-Type is 'text/plain'; returns an
         *     Object when request Content-Type is 'application/json' or 'application/xml'
         * @since 2015.2
         */
        const post = (requestBody) => {
            log.debug("requestBody", requestBody);
            var rectype = requestBody.recType;
            log.debug("rectype", rectype);

            var ssTitle = requestBody.title;

            //aggiunta titolo response
            switch (rectype) {
                case "customsearch_lista_subsidiaries":
                    ssTitle = "SUBSIDIARIES"
                    break;
                case "customsearchxxns_cg_stateprovince_search":
                    ssTitle = "STATES AND PROVINCES"
                    break;
                case "customsearchxxns_cg_terms":
                    ssTitle = "TERMS"
                    break;
                case "customsearchxxns_cg_account_receivable":
                    ssTitle = "RECEIVABLE ACCOUNTS"
                    break;
                case "customsearchxxns_cg_numbering_flow":
                    ssTitle = "NUMBERING FLOW"
                    break;
                case "customsearch_xxns_lista_sales_rep_cyber_":
                    ssTitle = "SALES REP"
                    break;
                case "customsearchxxns_industry_category_l1":
                    ssTitle = "INDUSTRY CATEGORY L1"
                    break;
                case "customsearchxxns_industry_category_l2":
                    ssTitle = "INDUSTRY CATEGORY L2"
                    break;
                case "customsearchxxns_size":
                    ssTitle = "SIZE"
                    break;
                case "customsearch_xxns_band_search":
                    ssTitle = "BAND"
                    break;
                case "customsearch_xxns_service_item_cg":
                    ssTitle = "SERVICE ITEM"
                    break;
                case "customsearch_xxns_customer_search_cg":
                    ssTitle = "CUSTOMER"
                    break;
                case "customsearch_xxns_end_user_search_cg":
                    ssTitle = "END USER"
                    break;
                case "customsearch_xxns_partner_search_cg":
                    ssTitle = "PARTNER"
                    break;
                case "customsearch_xxns_billing_schedule_cg":
                    ssTitle = "BILLING_SCHEDULE"
                    break;
                case "customsearch_xxns_sales_order_search_cg":
                    ssTitle = "SALES ORDER"
                    break;
                case "customsearch_xxns_group_search_cg":
                    ssTitle = "GROUP"
                    break;
                default:
                    log.error("ssTitle non presente")
            }

            log.debug("ssTitle", ssTitle);

            /*
            if (filters !== {}) {
                var filtri = [];
                for (var k in filters) {
                    log.debug({
                        title: k,
                        details: filters[k]
                    });
                    filtri.push(search.createFilter({
                        name: k,
                        operator: search.Operator.ANYOF,
                        values: filters[k]
                    })
                    );
                }
            }
            */

            if (requestBody.filters) {
                var filters = requestBody.filters;
                log.debug("filters", filters);
                // Versione con i filtri dinamici:
                // if (filters.length != 0) {
                var filtri = [];
                for (var k in filters) {
                    // Singolo filtro:
                    log.debug({
                        title: k,
                        details: filters[k]
                    });
                    log.debug({
                        title: "operator",
                        details: filters[k].operator
                    });
                    var op = 'search.Operator.' + filters[k].operator;
                    // Costruzione filtro dinamico
                    filtri.push(search.createFilter({
                        name: filters[k].name,
                        operator: eval(op),// Questo comando serve a convertire una stringa in istruzione JS: ESTREMAMENTE UTILE!
                        join: (filters[k].join ? filters[k].join : ""),

                        values: filters[k].value
                    })
                    );
                    log.debug({
                        title: "filtro " + k,
                        details: filtri[k]
                    });
                }
                // }

            } else {
                log.debug("NON HO FILTRI DINAMICI");
            }

            try {
                if (requestBody.filters) {
                    var result = SS_MODULE.ssResults(rectype, filtri)
                } else {
                    var result = SS_MODULE.ssResults(rectype, [])
                }
                log.debug("result", result);
                var resComp = SS_MODULE.compressOutput(result);
                var objSS = {};
                // log.debug("Titolo SavedSearch", itemSearchObj);
                objSS[ssTitle] = resComp;
                return objSS;

            } catch (e) {
                log.debug(e.title, e.message)
                return { error: e.message, title: e.title }
            }
        }
        return { get, put, post }
    });

// Esempio di payloadper la SS:
// {
//     "recType": "customsearchgold_tesoreria_customer",
//         "filters": [
//             {
//                 "name": "custrecord_nexil_ep_cv_abi",
//                 "operator": "IS",
//                 "join": "custrecord_nexil_ep_vp_customerid",
//                 "value": "06175"
//             },
//             {
//                 "name": "city",
//                 "operator": "IS",
//                 "join": "Address",
//                 "value": "Riadh"
//             }
//         ]
// }