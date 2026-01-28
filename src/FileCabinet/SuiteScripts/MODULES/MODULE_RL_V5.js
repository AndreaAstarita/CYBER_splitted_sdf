/**
* CLASS_RL.js
* @NApiVersion 2.1
*/
define(['N/log', 'N/record', 'N/query', 'N/search', 'N/file', 'N/runtime'],
    function (log, record, query, search, file, runtime) {
        // global object valid for the entire script and functions
        // Serve per associare le Sublist da caricare nei record con le join delle SS, nei casi in cui non abbiano lo stesso id.
        var objSublistJoin = {
            "addressbook": "Address",
            "recmachcustrecord_nexil_eleinv_customer": "CUSTRECORD_NEXIL_ELEINV_CUSTOMER",
            "submachine": "mseSubsidiary"
        }

        // ------------------------------- Funzioni di autogenerazione delle cartelle:
        function findFolder(folderName, folderParentName) {
            var customFilters = [];
            customFilters.push(["name", "is", folderName]);
            customFilters.push("AND");
            customFilters.push([
                "parent",
                "anyof",
                folderParentName ? folderParentName : "@NONE@",
            ]);
            var folderSearchObj = search.create({
                type: "folder",
                filters: customFilters,
                columns: ["internalid"],
            });
            var searchResultCount = folderSearchObj.runPaged().count;
            var folderId;
            if (searchResultCount >= 1) {
                folderSearchObj.run().each(function (result) {
                    folderId = result.getValue({
                        name: "internalid",
                    });
                    return false;
                });
            } else {
                return null;
            }
            return folderId;
        }

        function createFolder(nameFolder, folderParentId) {
            var folderRecord = record.create({
                type: record.Type.FOLDER,
                isDynamic: true,
            });
            folderRecord.setValue({
                fieldId: "name",
                value: nameFolder,
            });
            if (folderParentId) {
                folderRecord.setValue({
                    fieldId: "parent",
                    value: folderParentId,
                });
            }
            var folderId = folderRecord.save({
                enableSourcing: true,
                ignoreMandatoryFields: true,
            });
            return folderId;
        }
        // Generazione di folder a partire dai Path: Serve per evitare di cambiare gli ID quando si passa da un ambiente all'altro.
        function generateFolderFromPath(path) {
            var folderHierarchy = path.split("/");
            var parentFolder = null;
            folderHierarchy.forEach(function (element) {
                if (element) {
                    var folder = findFolder(element, parentFolder);
                    if (!folder) {
                        parentFolder = createFolder(element, parentFolder);
                    } else {
                        parentFolder = folder;
                    }
                }
            });

            return parentFolder;
        }

        function ssDocNumByExtId(extID) {
            var invoiceSearchObj = search.create({
                type: "transaction",
                settings: [{ "name": "consolidationtype", "value": "ACCTTYPE" }, { "name": "includeperiodendtransactions", "value": "F" }],
                filters:
                    [
                        ["type", "anyof", "CustInvc", "CustCred"],
                        "AND",
                        ["externalid", "anyof", extID],
                        "AND",
                        ["mainline", "is", "T"],
                        "AND",
                        ["taxline", "is", "F"]
                    ],
                columns:
                    [
                        search.createColumn({ name: "tranid", label: "Document Number" }),
                        search.createColumn({ name: "externalid", label: "External ID" })
                    ]
            });
            var searchResultCount = invoiceSearchObj.runPaged().count;
            var docNum = '';
            log.debug("ssDocNumFromExtId result count", searchResultCount);
            invoiceSearchObj.run().each(function (result) {
                docNum = result.getValue({ name: 'tranid' });
                log.debug("Document Number by ExtID: ", result.getValue({ name: 'tranid' }));
                // .run().each has a limit of 4,000 results
                return true;
            });
            log.debug("docNum", docNum)
            return docNum;
        }
        function searchIntID(recType, keyValue, keyField) {
            var customerSearchObj = search.create({
                type: recType,
                filters:
                    [
                        [keyField, "is", keyValue]
                    ],
                columns:
                    [
                        search.createColumn({ name: "internalid", label: "Internal ID" })
                    ]
            });
            var internalId = '';
            log.debug("query IntID by ExtID", customerSearchObj);
            var searchResultCount = customerSearchObj.runPaged().count;
            log.debug("result count IntID by ExtID", searchResultCount);
            customerSearchObj.run().each(function (result) {
                internalId = result.getValue({ name: 'internalid' });
                log.debug("IntID by ExtID: ", result.getValue({ name: 'internalid' }));
                // .run().each has a limit of 4,000 results
                return true;
            });
            return internalId;
        }
        function setPostingPeriod(trandate, rec) {
            var tdArray = trandate.split("/");
            log.debug({
                title: 'tdArray: ',
                details: tdArray
            });
            var m = '';
            if (tdArray[1] === '01') { m = 'Jan ' }
            if (tdArray[1] === '02') { m = 'Feb ' }
            if (tdArray[1] === '03') { m = 'Mar ' }
            if (tdArray[1] === '04') { m = 'Apr ' }
            if (tdArray[1] === '05') { m = 'May ' }
            if (tdArray[1] === '06') { m = 'Jun ' }
            if (tdArray[1] === '07') { m = 'Jul ' }
            if (tdArray[1] === '08') { m = 'Aug ' }
            if (tdArray[1] === '09') { m = 'Sep ' }
            if (tdArray[1] === '10') { m = 'Oct ' }
            if (tdArray[1] === '11') { m = 'Nov ' }
            if (tdArray[1] === '12') { m = 'Dec ' }
            var y = tdArray[2];
            log.debug({
                title: 'y: ',
                details: y
            });
            var textPeriod = m + y;
            log.debug({
                title: 'textPeriod: ',
                details: textPeriod
            });
            rec.setText({ fieldId: 'postingperiod', value: textPeriod, ignoreFieldChange: true });
            log.debug({
                title: 'TextPeriod inserito nel sistema: ',
                details: rec.getValue({ fieldId: 'postingperiod' })
            });
        }
        // Vediamo se funziona l'upload automatico
        function getInputFields(K, F, rec, typesObj, keyField) {
            // Condizioni di Esistenza:
            if (F !== '' && F !== null) {
                log.debug('il campo NON è NULLO: ' + F);
                if (typesObj.select.indexOf(K) === -1 && typesObj.date.indexOf(K) === -1 && typesObj.multiselect.indexOf(K) === -1
                    && K !== "custpage_2663_entity_file_format") { // Eccezione per il record type Bank Details
                    log.debug('il campo è di tipo string');
                    rec.setValue({ fieldId: K, value: F, ignoreFieldChange: true });
                    log.debug({
                        title: K,
                        details: rec.getValue({ fieldId: K })
                    });
                } else if (typesObj.select.indexOf(K) !== -1 // Introduco una condizione SOLO PER I RECORD BANK DETAILS
                    || (K === "custpage_2663_entity_file_format")) {
                    log.debug('il campo ' + K + ' è di tipo select con indice: ' + typesObj.select.indexOf(K));
                    // Verifico se viene passato l'Internal ID oppure l'externalId
                    if (Object.keys(F)[0] === 'internalId') {
                        log.debug({
                            title: 'Istruzione Inserimento campi lista:',
                            details: 'rec.setValue({ fieldId:' + K + ', value:' + F.internalId + ', ignoreFieldChange: true });'
                        });
                        //try {
                        rec.setValue({ fieldId: K, value: F.internalId, ignoreFieldChange: true });
                        log.debug({
                            title: 'valore -' + K + '- inserito:',
                            details: F.internalId
                        });
                        //}
                        // catch (e) {
                        //     log.debug({
                        //         title: 'ERRORE rec.setValue:',
                        //         details: e
                        //     });
                        // }

                    } else {
                        log.debug('internal id ASSENTE');
                        // Get external ID:
                        var ext = Object.keys(F)[0];
                        log.debug({
                            title: 'ext:',
                            details: ext
                        });
                        var recordType = ext.split('__')[0];
                        log.debug({
                            title: 'recordType:',
                            details: recordType
                        });
                        // var extValue = Object.values(F)[0];
                        var extValue = JSON.stringify(F).split(':')[1];
                        extValue = extValue.replace('"', '').replace('}', '');
                        extValue = extValue.replace('"', '');
                        log.debug({
                            title: 'extValue:',
                            details: extValue
                        });
                        // Find the corresponding Internal ID:

                        var internalId = searchIntID(recordType, extValue, keyField);
                        log.debug({
                            title: 'internalId da externalId:',
                            details: '-' + internalId + '-'
                        });
                        // GET EXCEPTION INVALID EXTERNALID:
                        if (!internalId || internalId === '' || internalId === null) {
                            log.debug({
                                title: 'sono in exception:',
                                details: 'internalID da externalID NON TROVATO'
                            });
                            var exception_err = 'Invalid field value ' + extValue + ' for ' + recordType;
                            throw exception_err;
                            //return exception_err;
                        }

                        // Assign the corresponding Internal ID:
                        rec.setValue({ fieldId: K, value: internalId });
                        log.debug({
                            title: K + ' ext INSERITO:',
                            details: rec.getValue({ fieldId: K })
                        });
                    } // Fine condizione sugli externalId
                    // ECCEZIONE VIENE FATTA PER IL CAMREC DATA: ad esso deve essere associata la funzione data
                } else if (typesObj.date.indexOf(K) !== -1 && F !== '') {
                    log.debug('il campo è di tipo date con indice: ' + typesObj.date.indexOf(K));
                    rec.setValue({ fieldId: K, value: new Date(EuropeoAnglosassone(F)), ignoreFieldChange: true });
                    log.debug({
                        title: 'Data inserita nel sistema: ',
                        details: rec.getValue({ fieldId: K })
                    });
                    // AGGIUNGO ECCEZIONE PER IL CAMPO TRANDATE CHE DEVE SETTARE ANCHE IL "POSTING PERIOD"
                    if (K === 'trandate') {
                        setPostingPeriod(F, rec);
                    }
                } else if (typesObj.multiselect.indexOf(K) !== -1) {
                    log.debug('il campo ' + K + ' è di tipo multiselect con indice: ' + typesObj.multiselect.indexOf(K));
                    // Verifico se viene passato un array di Internal ID oppure di externalId
                    if (Object.keys(F)[0] === 'internalId') {
                        log.debug({
                            title: 'Istruzione Inserimento array di valori:',
                            details: 'rec.setValue({ fieldId:' + K + ', value: [' + F.internalId + '], ignoreFieldChange: true });'
                        });
                        log.debug({
                            title: 'Multiselect Type',
                            details: typeof(F.internalId)
                        });
                        log.debug({
                            title: 'Multiselect Value',
                            details: F.internalId
                        });
                        
                        const internalIds = Array.isArray(F.internalId) ? F.internalId : [F.internalId]; // Convert to array if not already
                        log.debug({
                            title: 'Array.isArray(F.internalId)',
                            details: Array.isArray(F.internalId)
                        });
                        // const internalIds = F.internalId.map(f => f);
                        rec.setValue({ fieldId: K, value: F.internalId, ignoreFieldChange: true });
                        log.debug({
                            title: 'valori array -' + K + '- inseriti:',
                            details: rec.getValue({fieldId:K})
                        });
                        
                    } else {
                        log.debug('internal ids ASSENTI');
                        // DA SVILUPPARE!!!!!
                    }

                }

            } // Chiude l'IF iniziale
        }

            function insertInputSublistFields(list, K, F, rec, typesObj, keyField) {
                if (typesObj.select.indexOf(K) === -1 && typesObj.date.indexOf(K) === -1) {
                    try {
                        // rec.setValue({ sublistId: list, fieldId: K, value: F });
                        rec.setCurrentSublistValue({ sublistId: list, fieldId: K, value: F, forceSyncSourcing: true });
                    } catch (e) {
                        log.debug({
                            title: 'ERRORE rec.setValue:',
                            details: e
                        });
                    }
                    log.debug({
                        title: K,
                        details: rec.getCurrentSublistValue({ sublistId: list, fieldId: K })
                    });
                } else if (typesObj.select.indexOf(K) !== -1) {
                    log.debug('il campo di linea ' + K + ' è di tipo select con indice: ' + typesObj.select.indexOf(K));
                    if (Object.keys(F)[0] === 'internalId') {
                        log.debug({
                            title: 'Istruzione Inserimento campi lista di Linea:',
                            details: 'rec.setCurrentSublistValue({ sublistId:' + list + ', fieldId:' + K + ', value:' + F.internalId + ', forceSyncSourcing: true, ignoreFieldChange: false });'
                        });
                        try {
                            rec.setCurrentSublistValue({ sublistId: list, fieldId: K, value: F.internalId, forceSyncSourcing: true, ignoreFieldChange: false });
                        } catch (e) {
                            log.debug({
                                title: 'ERRORE rec.setValue:',
                                details: e
                            });
                        }
                        log.debug({
                            title: K,
                            details: rec.getCurrentSublistValue({ sublistId: list, fieldId: K })
                        });

                    } else {
                        log.debug('internal id ASSENTE');
                        // Get external ID:
                        var ext = Object.keys(F)[0];
                        log.debug({
                            title: 'ext:',
                            details: ext
                        });
                        var recordType = ext.split('__')[0];
                        log.debug({
                            title: 'recordType:',
                            details: recordType
                        });
                        // var extValue = Object.values(F)[0];
                        var extValue = JSON.stringify(F).split(':')[1];
                        extValue = extValue.replace('"', '').replace('}', '');
                        extValue = extValue.replace('"', '');
                        log.debug({
                            title: 'extValue:',
                            details: extValue
                        });
                        // Find the corresponding Internal ID:

                        var internalId = searchIntID(recordType, extValue, keyField);
                        // GET EXCEPTION INVALID EXTERNALID:
                        if (!internalId || internalId === '') {
                            var exception_err = 'Invalid field value ' + extValue + ' for ' + recordType;
                            throw exception_err;
                            // return exception_err;
                        }

                        // Assign the corresponding Internal ID:
                        rec.setCurrentSublistValue({ sublistId: list, fieldId: K, value: internalId, forceSyncSourcing: true });
                        log.debug({
                            title: K + ' ext INSERITO:',
                            details: rec.getCurrentSublistValue({ sublistId: list, fieldId: K })
                        });
                    } // Fine condizione sugli externalID-InternalId

                } else if (typesObj.date.indexOf(K) !== -1 && F !== '') {
                    try {
                        rec.setCurrentSublistValue({ sublistId: list, fieldId: K, value: new Date(EuropeoAnglosassone(F)), forceSyncSourcing: true });
                    } catch (e) {
                        log.debug({
                            title: 'ERRORE rec.setValue:',
                            details: e
                        });
                    }
                    log.debug({
                        title: 'Data inserita nel sistema: ',
                        details: rec.getCurrentSublistValue({ sublistId: list, fieldId: K })
                    });
                }
            }
            function updateInputSublistFields(list, K, F, line, typesObj) {
                if (typesObj.select.indexOf(K) === -1 && typesObj.date.indexOf(K) === -1) {
                    line.setCurrentSublistValue({ sublistId: list, fieldId: K, value: F });
                    log.debug({
                        title: K,
                        details: line.getCurrentSublistValue({ sublistId: list, fieldId: K })
                    });
                } else if (typesObj.select.indexOf(K) !== -1) {
                    line.setCurrentSublistValue({ sublistId: list, fieldId: K, value: F.internalId });
                } else if (typesObj.date.indexOf(K) !== -1 && F !== '') {
                    line.setCurrentSublistValue({ sublistId: list, fieldId: K, value: new Date(EuropeoAnglosassone(F)) });
                    log.debug({
                        title: 'Data inserita nel sistema: ',
                        details: line.getCurrentSublistValue({ sublistId: list, fieldId: K })
                    });
                }
            }
            function getFieldTypes(allFields, record, fieldObj, level, sublist) {
                var fieldDate = new Array();
                var fieldString = new Array();
                var fieldSelect = new Array();
                var fieldMultiSelect = new Array();
                // var fieldNumber=[]; // rate => is the type of number

                for (var index = 0; index < allFields.length; index++) {
                    // CAMPI DI TESTATA
                    if (level == 'testata') {
                        if (record.getField(allFields[index]) !== null) {
                            var t = record.getField(allFields[index]).type;
                            if (t === 'date') {
                                fieldDate.push(allFields[index]);
                            }
                            if (t === 'select') {
                                fieldSelect.push(allFields[index]);
                            }
                            if (t === 'text') {
                                fieldString.push(allFields[index]);
                            }
                            // Aggiungo il tipo Multiselect
                            if (t === 'multiselect') {
                                fieldMultiSelect.push(allFields[index]);
                            }
                        }
                    } else if (level == 'linea') {
                        try {
                            if (record.getSublistField({ sublistId: sublist, fieldId: allFields[index], line: 0 }) !== null) {
                                var t = record.getSublistField({ sublistId: sublist, fieldId: allFields[index], line: 0 }).type;
                                if (t === 'date') {
                                    fieldDate.push(allFields[index]);
                                }
                                if (t === 'select') {
                                    fieldSelect.push(allFields[index]);
                                }
                                if (t === 'text') {
                                    fieldString.push(allFields[index]);
                                }
                                // Aggiungo il tipo Multiselect
                                if (t === 'multiselect') {
                                    fieldMultiSelect.push(allFields[index]);
                                }
                            }
                        } catch (e) {
                            log.debug({
                                title: 'errore condizione record.getSublistField: ',
                                details: 'record.getSublistField({ sublistId: ' + sublist + ', fieldId: ' + allFields[index] + ', line: 0 })'
                            });
                        }

                    } else if (level == 'subrecord') {
                        if (record.getField(allFields[index]) !== null) {
                            var t = record.getField(allFields[index]).type;
                            if (t === 'date') {
                                fieldDate.push(allFields[index]);
                            }
                            if (t === 'select') {
                                fieldSelect.push(allFields[index]);
                            }
                            if (t === 'text') {
                                fieldString.push(allFields[index]);
                            }
                            // Aggiungo il tipo Multiselect
                            if (t === 'multiselect') {
                                fieldMultiSelect.push(allFields[index]);
                            }
                        }
                    }

                }
                fieldObj.date = fieldDate;
                fieldObj.select = fieldSelect;
                fieldObj.string = fieldString;
                fieldObj.multiselect = fieldMultiSelect;
                return fieldObj;
            }
            function EuropeoAnglosassone(dataSearch) {
                log.debug('dataSearch: ' + dataSearch);
                var cmdArray = dataSearch.split("/");
                for (var i = 0; i < cmdArray.length; i++) {
                    msgText = cmdArray[i];
                }
                newDate = String(cmdArray[1] + '/' + cmdArray[0] + '/' + cmdArray[2]);
                log.debug('newDate: ' + newDate);

                return newDate;
            }

            function searchLinesID(recType, intID, key, lineIdFIeld) {
                var invoiceSearchObj = search.create({
                    type: recType,
                    filters:
                        [
                            ["internalid", "anyof", intID]
                        ],
                    columns:
                        [
                            // search.createColumn({name: "line"}),
                            search.createColumn({
                                name: lineIdFIeld,
                                join: key,
                                sort: search.Sort.ASC // or search.Sort.DESC for descending order
                            })
                        ]
                });

                log.debug({
                    title: 'invoiceSearchObj: ',
                    details: invoiceSearchObj
                });

                var lineId = [];
                var searchResultCount = invoiceSearchObj.runPaged().count;
                log.debug("invoiceSearchObj result count", searchResultCount);
                invoiceSearchObj.run().each(function (result) {
                    lineId.push(result.getValue({ name: lineIdFIeld, join: key }));
                    return true;
                });
                return lineId;
            }

            // Funzione di salvataggio record:
            function getDataRecord(inputDatas, recordType, JSONrecordTypeLineID, keyField) {
                // Eseguo il parse del recordTypeLineID se è stato passato come JSON:
                if (JSONrecordTypeLineID) {
                    var JSONrecordTypeLineID = JSON.parse(JSONrecordTypeLineID);
                }
                try {
                    var Int_ID = searchIntID(recordType, inputDatas[keyField], keyField);

                    // SONO IN CREAZIONE:
                    if (Int_ID === '') {
                        var REC = record.create({
                            type: recordType,
                            isDynamic: true
                        });
                        log.debug({
                            title: 'SONO IN CREAZIONE'
                        });
                    }

                    // SONO IN UPDATE:
                    else {
                        var REC = record.load({
                            type: recordType,
                            id: Int_ID,
                            isDynamic: true
                        });
                        log.debug({
                            title: 'SONO IN UPDATE',
                            details: Int_ID
                        });
                    }
                    // GET ALL FIELDS OF RECORD TYPE:
                    var fieldNames = REC.getFields();
                    var fieldObjHead = {
                        date: new Array(),
                        select: new Array(),
                        string: new Array()
                    };
                    fieldObjHead = getFieldTypes(fieldNames, REC, fieldObjHead, 'testata', null);

                    log.debug({
                        title: 'fieldObjHead.date',
                        details: fieldObjHead.date
                    });
                    log.debug({
                        title: 'fieldObjHead.string',
                        details: fieldObjHead.string
                    });
                    log.debug({
                        title: 'fieldObjHead.select',
                        details: fieldObjHead.select
                    });
                    log.debug({
                        title: 'fieldObjHead.multiselect',
                        details: fieldObjHead.multiselect
                    });

                    for (var key in inputDatas) {
                        if (Array.isArray(inputDatas[key]) !== true) {

                            // if(key === 'custbody_nexil_numb_flowref'){
                            // REC.setValue({ fieldId: key, value: inputDatas[key].internalId, ignoreFieldChange: true });
                            // REC.setValue({ fieldId: 'custbody_nexil_numb_flowref', value: '7', ignoreFieldChange: true });
                            //}else{
                            getInputFields(key, inputDatas[key], REC, fieldObjHead, keyField);
                            //}     
                        } else {
                            // Get typeFields in lines:
                            var fieldNamesSublist = REC.getSublistFields({ sublistId: key });
                            var fieldObjLines = {
                                date: new Array(),
                                select: new Array(),
                                string: new Array()
                            };
                            log.debug({
                                title: 'fieldNamesSublist',
                                details: fieldNamesSublist
                            });
                            fieldObjLines = getFieldTypes(fieldNamesSublist, REC, fieldObjLines, 'linea', key);
                            log.debug({
                                title: 'fieldObjLines.date',
                                details: fieldObjLines.date
                            });
                            log.debug({
                                title: 'fieldObjLines.string',
                                details: fieldObjLines.string
                            });
                            log.debug({
                                title: 'fieldObjLines.select',
                                details: fieldObjLines.select
                            });

                            // Devo distinguere le linee da inserire da quelle da flaggare
                            // per ora la condizione la metto sui recordType, poi la generalizzerò:
                            /*if (recordType === "customerpayment" ||
                                (recordType === "creditmemo" && key === "apply")) { // Nel caso della CreditMemo ho sia items normali che Items da flaggare e quindi imposto la condizione sia sul recordType che sulla Sublist
                            */
                            if (key === "apply") { // "credit" se voglio associare delle JE invece che fare il pagamento

                                if (recordType === "customerpayment") {
                                    var totField = 'payment'
                                } else {
                                    var totField = 'total'
                                }

                                log.debug({
                                    title: 'Payment prima delle righe:',
                                    details: REC.getValue({ fieldId: totField })
                                });
                                var paymentAssigned = REC.getValue({ fieldId: totField });

                                var sumApplied = 0;
                                // REsetto a false tutte le linee prima di selezionare quelle giuste:
                                var nLines = REC.getLineCount({
                                    sublistId: key
                                });
                                for (var iii = 0; iii < nLines; iii++) {
                                    REC.selectLine({
                                        sublistId: key,
                                        line: iii
                                    });
                                    log.debug({
                                        title: 'resetto a false la linea:' + iii
                                    });
                                    REC.setCurrentSublistValue({
                                        sublistId: key,
                                        fieldId: 'apply',
                                        value: false,
                                    });
                                } // Fine reset linee

                                var lines = inputDatas[key];
                                log.debug({
                                    title: 'Cominciano gli items da flaggare'
                                });
                                // Non so perchè ma questo try/catch è fondamentale
                                try {
                                    lines.forEach(function (item) {
                                        // CICLO SUGLI ELEMENTI DELLA SINGOLA LINEA:
                                        for (var lineakey in item) {
                                            // SE NON HO SUBRECORDS:
                                            if (Array.isArray(item[lineakey]) !== true) {
                                                // inserisco la SS che estrae il Document Number (campo refnum) a partire dall'external ID che viene passato nel payload
                                                if (lineakey === "externalid") {
                                                    var extIDInv = item[lineakey];
                                                    var refnum = ssDocNumByExtId(extIDInv); // estraggo il document number dall'externalid dell'Invoice
                                                } else if (lineakey === "amount") {
                                                    var amount = item[lineakey];
                                                }
                                                // if (lineakey === "refnum") {
                                                //     var refnum = item[lineakey];
                                                // } else if (lineakey === "amount") {
                                                //     var amount = item[lineakey];
                                                // }
                                            }
                                        } // Fine ciclo elementi linea
                                        log.debug({
                                            title: 'refnum:' + refnum + '  amount: ' + amount
                                        });

                                        // cerca la linea con il campo refnum corrispondente alla variabile e poi la seleziona per assegnare i valori di debit e credit
                                        var lineApply = REC.findSublistLineWithValue({
                                            sublistId: key,
                                            fieldId: 'refnum',
                                            value: refnum
                                        });
                                        log.debug('lineApply', lineApply);

                                        REC.selectLine({
                                            sublistId: key,
                                            line: lineApply
                                        });
                                        log.debug({
                                            title: 'ho trovato la linea'
                                        });
                                        REC.setCurrentSublistValue({
                                            sublistId: key,
                                            fieldId: 'apply',
                                            value: true,
                                        });
                                        log.debug({
                                            title: 'ho messo Apply: true'
                                        });
                                        // set amount
                                        REC.setCurrentSublistValue({
                                            sublistId: key,
                                            fieldId: 'amount',
                                            value: amount
                                        });
                                        log.debug({
                                            title: 'ho messo amount:',
                                            details: REC.getCurrentSublistValue({
                                                sublistId: key,
                                                fieldId: 'amount'
                                            })
                                        });
                                        REC.commitLine({
                                            sublistId: 'apply',
                                            ignoreRecalc: true,
                                        });
                                        sumApplied += amount; // aggiorno la somma
                                    }); // fine ciclo sulle linee
                                } catch (e) {
                                    log.debug({
                                        title: 'Errore nella assegnazione delle righe:',
                                        details: e
                                    });
                                }

                                // Controllo il payment:
                                log.debug({
                                    title: 'Payment Dopo le righe:',
                                    details: REC.getValue({ fieldId: totField })
                                });

                                if (recordType === "customerpayment") {
                                    // Assegno i totali del pagamento
                                    if (paymentAssigned > 0) {
                                        REC.setValue({ fieldId: 'payment', value: paymentAssigned });
                                    }
                                    REC.setValue({ fieldId: 'total', value: paymentAssigned });
                                    REC.setValue({ fieldId: 'applied', value: sumApplied });
                                    REC.setValue({ fieldId: 'unapplied', value: (paymentAssigned - sumApplied) });
                                } else {
                                    // Assegno i totali del pagamento
                                    REC.setValue({ fieldId: totField, value: paymentAssigned });
                                }

                                // fine assegnazione totali del pagameto

                            }
                            else if (key === "credit" && recordType === "customerpayment") { // "credit" se voglio associare delle JE invece che fare il pagamento

                                var totField = 'payment'

                                log.debug({
                                    title: 'Payment prima delle righe: Aggancio alla JE',
                                    details: REC.getValue({ fieldId: totField })
                                });
                                // var paymentAssigned = REC.getValue({ fieldId: totField });

                                // var sumApplied = 0;
                                // REsetto a false tutte le linee prima di selezionare quelle giuste:
                                var nLines = REC.getLineCount({
                                    sublistId: key
                                });
                                for (var iii = 0; iii < nLines; iii++) {
                                    REC.selectLine({
                                        sublistId: key,
                                        line: iii
                                    });
                                    log.debug({
                                        title: 'resetto a false la linea:' + iii
                                    });
                                    REC.setCurrentSublistValue({
                                        sublistId: key,
                                        fieldId: 'apply',
                                        value: false,
                                    });
                                } // Fine reset linee

                                var lines = inputDatas[key];
                                log.debug({
                                    title: 'Cominciano gli items da flaggare'
                                });
                                // Non so perchè ma questo try/catch è fondamentale
                                try {
                                    lines.forEach(function (item) {
                                        // CICLO SUGLI ELEMENTI DELLA SINGOLA LINEA:
                                        for (var lineakey in item) {
                                            // SE NON HO SUBRECORDS:
                                            if (Array.isArray(item[lineakey]) !== true) {
                                                if (lineakey === "refnum") {
                                                    var refnum = item[lineakey];
                                                } else if (lineakey === "amount") {
                                                    var amount = item[lineakey];
                                                }
                                            }
                                        } // Fine ciclo elementi linea
                                        log.debug({
                                            title: 'refnum:' + refnum + '  amount: ' + amount
                                        });

                                        // cerca la linea con il campo refnum corrispondente alla variabile e poi la seleziona per assegnare i valori di debit e credit
                                        var lineApply = REC.findSublistLineWithValue({
                                            sublistId: key,
                                            fieldId: 'refnum',
                                            value: refnum
                                        });
                                        log.debug('lineApply', lineApply);
                                        // Seleziona la linea che diventerà la currentLine
                                        REC.selectLine({
                                            sublistId: key,
                                            line: lineApply
                                        });
                                        log.debug({
                                            title: 'ho trovato la linea'
                                        });
                                        REC.setCurrentSublistValue({
                                            sublistId: key,
                                            fieldId: 'apply',
                                            value: true,
                                        });
                                        log.debug({
                                            title: 'ho messo Apply CREDITS: true'
                                        });
                                        // set amount
                                        REC.setCurrentSublistValue({
                                            sublistId: key,
                                            fieldId: 'amount',
                                            value: amount
                                        });
                                        log.debug({
                                            title: 'ho messo amount JE:',
                                            details: REC.getCurrentSublistValue({
                                                sublistId: key,
                                                fieldId: 'amount'
                                            })
                                        });
                                        REC.commitLine({
                                            sublistId: key,
                                            ignoreRecalc: true,
                                        });
                                        // sumApplied += amount; // aggiorno la somma
                                    }); // fine ciclo sulle linee
                                } catch (e) {
                                    log.debug({
                                        title: 'Errore nella assegnazione delle righe JE:',
                                        details: e
                                    });
                                }

                            }
                            // Aggiungo la parte riguardante i file da allegare:
                            else if (key === "files") {
                                var files = inputDatas[key];
                                log.debug({
                                    title: 'Comincia il file'
                                });
                                files.forEach(function (fileaAttributes) {
                                    // CICLO SUGLI ELEMENTI DEL FILE:
                                    var fileObj = file.create({
                                        name: fileaAttributes.fileName,
                                        fileType: file.Type[fileaAttributes.type],
                                        contents: fileaAttributes.fileContent,
                                        folder: fileaAttributes.folderId
                                    });

                                    var fileId = fileObj.save();

                                    log.audit({
                                        title: 'File Created Successfully',
                                        details: {
                                            fileId: fileId,
                                            fileName: fileaAttributes.fileName
                                        }
                                    });

                                    // Aggancio del file al record che stiamo costruendo:
                                    REC.setValue({
                                        fieldId: fileaAttributes.fieldId,
                                        value: fileId
                                    });
                                });

                            }
                            // Ricomincia la parte standard:
                            else {
                                // REcord nuovo con nuovi subrecord:
                                if (Int_ID == '') {
                                    REC.selectNewLine({
                                        sublistId: key
                                    });
                                    var lines = inputDatas[key];
                                    log.debug({
                                        title: 'Cominciano gli items'
                                    });

                                    // CICLO SULLE LINEE:
                                    lines.forEach(function (item) {
                                        // CICLO SUGLI ELEMENTI DELLA SINGOLA LINEA:
                                        for (var lineakey in item) {
                                            // SE NON HO SUBRECORDS:
                                            if (Array.isArray(item[lineakey]) !== true) {
                                                insertInputSublistFields(key, lineakey, item[lineakey], REC, fieldObjLines, keyField);
                                            }
                                            // Se invece ho dei subrecords:
                                            else {
                                                var subrecordInvDetail = REC.getCurrentSublistSubrecord({
                                                    sublistId: key,
                                                    fieldId: lineakey
                                                });
                                                // Get fields Subrecord:
                                                var fieldNamesSubrecord = REC.getFields({ fieldId: lineakey });
                                                var fieldObjSubrec = {
                                                    date: new Array(),
                                                    select: new Array(),
                                                    string: new Array()
                                                };
                                                fieldObjSubrec = getFieldTypes(fieldNamesSubrecord, REC, fieldObjSubrec, 'subrecord', key);
                                                log.debug({
                                                    title: 'fieldObjSubrec.date',
                                                    details: fieldObjSubrec.date
                                                });
                                                log.debug({
                                                    title: 'fieldObjSubrec.string',
                                                    details: fieldObjSubrec.string
                                                });
                                                log.debug({
                                                    title: 'fieldObjSubrec.select',
                                                    details: fieldObjSubrec.select
                                                });
                                                var subLines = item[lineakey];
                                                subLines.forEach(function (subrec) {
                                                    for (var subreckey in subrec) {
                                                        getInputFields(subreckey, subrec[subreckey], subrecordInvDetail, fieldObjSubrec);
                                                    }
                                                });
                                            }
                                        } // FINE CAMPI DEGLI ITEMS
                                        REC.commitLine({
                                            sublistId: key
                                        });
                                    });
                                } // FINE CREAZIONE
                                else {
                                    var lines = inputDatas[key];
                                    log.debug({
                                        title: '[Update] Cominciano gli items',
                                        details: "key: " + key
                                    });
                                    // SCOMPOSIZIONE JSON recordTypeLineID IN BASE ALLA SUBLIST:
                                    /*
                                    Evoluzione della libreria che consente di avere un identificativo di linea diverso per ciascuna sublist.
                                    es: 
                                        {
                                            "item":"lineid",
                                            "addressbook": "addresslabel"
                                        }
                                    */
                                    if (JSONrecordTypeLineID[key]) {
                                        var recordTypeLineID = JSONrecordTypeLineID[key];
                                        log.debug({
                                            title: 'recordTypeLineID per la sublist: ' + key,
                                            details: recordTypeLineID
                                        });
                                    } else {
                                        log.error('recordTypeLineID', 'Non ho trovato il recordTypeLineID per la sublist: ' + key)
                                    }

                                    // Verifico se gli id delle Sublist rientrano nelle eccezioni, altrimenti li uso direttamente per la SS
                                    if (objSublistJoin[key]) {
                                        var sublistSS = objSublistJoin[key]
                                    } else {
                                        var sublistSS = key
                                    }
                                    // Effettua un controllo sul tipo di campo utilizzato come chiave di linea.
                                    // Se il campo è di tipo "select" devo utilizzare l'Internal ID nella SS delle linee
                                    if (fieldObjLines.select.indexOf(recordTypeLineID) !== -1) {
                                        var fieldSublistSS = 'internalId';
                                    } else {
                                        var fieldSublistSS = recordTypeLineID;
                                    }

                                    // CICLO SULLE LINEE:
                                    lines.forEach(function (item) {
                                        // ULTERIORE SUDDIVIDIONE DELLA PROCEDURA IN BASE AL FATTO CHE LA LINEA VENGA CREATA OPPURE AGGIORNATA:
                                        // log.debug('searchLinesID:', 'searchLinesID(' + recordType + ', ' + Int_ID + ', '+sublistSS+', ' + fieldSublistSS + ')');
                                        // var linesID = searchLinesID(recordType, Int_ID, sublistSS, fieldSublistSS);
                                        // log.debug({
                                        //     title: 'linesID',
                                        //     details: linesID
                                        // });

                                        // Devo modificare l'estrazione delle linee perchè l'ordine di estrazione è variabile e può sputtanare tutte le assegnazioni:
                                        // Se la linea è NUOVA (creazione): quindi l'elemento cercato NON è presente nell'array
                                        // controllo se il campo discriminante è una lista o un campo normale:
                                        var nLine = REC.findSublistLineWithValue({
                                            sublistId: key,
                                            fieldId: recordTypeLineID,
                                            value: ((fieldObjLines.select.indexOf(recordTypeLineID) !== -1) ? item[recordTypeLineID].internalId : item[recordTypeLineID]) // Importante fare la distinzione tra i campi di lista e tutti gli altri tipi
                                        });
                                        log.debug('nLine', nLine);
                                        log.debug({
                                            title: 'Valore campo discriminante:',
                                            details: ((fieldObjLines.select.indexOf(recordTypeLineID) !== -1) ? item[recordTypeLineID].internalId : item[recordTypeLineID])
                                        });

                                        // CREAZIONE O AGGIORNAMENTO DELLE LINEE:
                                        if (nLine == -1) {
                                            REC.selectNewLine({
                                                sublistId: key
                                            });
                                        } else {
                                            var selectedLine = REC.selectLine({
                                                sublistId: key,
                                                line: nLine
                                            })
                                        }
                                        // CICLO SUGLI ELEMENTI DELLA SINGOLA LINEA:
                                        for (var lineakey in item) {
                                            // SE NON HO SUBRECORDS:
                                            if (Array.isArray(item[lineakey]) !== true) {
                                                if (nLine == -1) {
                                                    insertInputSublistFields(key, lineakey, item[lineakey], REC, fieldObjLines, keyField);
                                                }
                                                else {
                                                    updateInputSublistFields(key, lineakey, item[lineakey], selectedLine, fieldObjLines);
                                                }
                                            }
                                            // Se invece ho dei subrecords:
                                            else {
                                                log.debug({
                                                    title: recordTypeLineID,
                                                    details: item[recordTypeLineID]
                                                });
                                                // SE LA LINEA è NUOVA:
                                                if (nLine == -1) {
                                                    var subrecordInvDetail = REC.getCurrentSublistSubrecord({
                                                        sublistId: key,
                                                        fieldId: lineakey
                                                    });
                                                } else {
                                                    // Recupero il numero della linea che sto considerando anche senza avere un campo che contiene il progressivo. Fantastico!!! 
                                                    var currentLine = REC.findSublistLineWithValue({ sublistId: key, fieldId: recordTypeLineID, value: item[recordTypeLineID] });
                                                    log.debug({
                                                        title: 'currentLine',
                                                        details: currentLine
                                                    });

                                                    var subrecordInvDetail = REC.getCurrentSublistSubrecord({
                                                        sublistId: key,
                                                        fieldId: lineakey
                                                    });
                                                }

                                                // Get fields Subrecord:
                                                var fieldNamesSubrecord = REC.getFields({ fieldId: lineakey });
                                                var fieldObjSubrec = {
                                                    date: new Array(),
                                                    select: new Array(),
                                                    string: new Array()
                                                };
                                                fieldObjSubrec = getFieldTypes(fieldNamesSubrecord, REC, fieldObjSubrec, 'subrecord', key);
                                                log.debug({
                                                    title: 'fieldObjSubrec.date',
                                                    details: fieldObjSubrec.date
                                                });
                                                log.debug({
                                                    title: 'fieldObjSubrec.string',
                                                    details: fieldObjSubrec.string
                                                });
                                                log.debug({
                                                    title: 'fieldObjSubrec.select',
                                                    details: fieldObjSubrec.select
                                                });
                                                var subLines = item[lineakey];
                                                subLines.forEach(function (subrec) {
                                                    for (var subreckey in subrec) {
                                                        log.debug({
                                                            title: subreckey,
                                                            details: subrec[subreckey]
                                                        });
                                                        getInputFields(subreckey, subrec[subreckey], subrecordInvDetail, fieldObjSubrec);
                                                    }
                                                });
                                            }
                                        } // FINE CAMPI LINEA 
                                        if (nLine == -1) {
                                            REC.commitLine({
                                                sublistId: key
                                            });
                                            log.debug("commit di una NUOVA LINEA");
                                        } else {
                                            selectedLine.commitLine({
                                                sublistId: key
                                            });
                                            log.debug({
                                                title: 'selectedLine committata:',
                                                details: nLine
                                            });
                                        }
                                    });
                                } // FINE MODIFICA LINEA 0 
                            } // Fine else customer payments

                        } // FINE ITEMS
                    } // FINE ASSEGNAZIONE CAMPI
                    log.debug('REC: ', REC);

                    var id = REC.save({
                        enableSourcing: true,
                        ignoreMandatoryFields: true
                    });
                    log.debug('record save with id', id);
                    return { internalId: id, success: true };
                } catch (e) {
                    var errorStack = e.stack;
                    log.debug({
                        title: 'ERRORE ESTESO:',
                        details: errorStack
                    });
                    log.error({
                        title: e.name,
                        details: e.message
                    });
                    if (!e.message) {
                        var error = e;
                        log.debug('e.message is undefined.<br>Set error to e:', e);
                    } else {
                        var error = e.message;
                        log.debug('e.message is defined.<br>Set error to e.message:', e.message);
                    }

                    return {
                        error: {
                            code: e.name,
                            message: e.message,
                            full_error: (e.message ? (e.name + ': ' + e.message) : e)
                        }
                    };
                } // END CATCH
            } // END FUNCTION


            return {
                getDataRecord: getDataRecord
            }
        });


// var scriptObj = runtime.getCurrentScript();
// var recType = scriptObj.getParameter({ name: 'custscript_rl_recordtype_mod' });
// log.debug('Script parameter recType: ' + scriptObj.getParameter({ name: 'custscript_rl_recordtype_mod' }));
// // MODIFICA IMPORTANTE: il parametro per identificare le linee diventa un json perchè ogni linea viene identificata da un campo diverso.
// // ATTENZIONE: quando siamo in update sulle linee NON DEVO INSERIRE IL NUMERO DI LINEA (es: "line":0)
// var recordTypeLineID = JSON.parse(scriptObj.getParameter({ name: 'custscript_rl_recordtypelineid_mod' }));
// log.debug('Script parameter recordTypeLineID: ' + scriptObj.getParameter({ name: 'custscript_rl_recordtypelineid_mod' }));
// var keyfield = scriptObj.getParameter({ name: 'custscript_rl_keyfield_mod' });
// log.debug('Script parameter keyField: ' + scriptObj.getParameter({ name: 'custscript_rl_keyfield_mod' }));


/*
ISTRUZIONI MODULO RESTLET:
    insieme di funzioni con lo scopo di standardizzare la creazione e l'update di record a partire da una chiamata restlet
    PARAMETRI: getDataRecord(inputDatas, recordType, recordTypeLineID, keyField)
        inputDatas: payload in formato JSON inviato dal cliente contenente tutti i dati
        recordType: il record type sul quale si deve agire
        recordTypeLineID: campo che identifica univocamente le linee (nel caso siano presenti campi di linea: SOLO IN UPDATE)
        keyField: campo che identifica univocamente il record (solitamente o l'internalId o l'externalId)
*/
/*
ALTRA MODIFICA IMPORTANTE:
se vogliamo inserire un allegato dobbiamo scrivere il file in base64 direttamente nel payload ed inserire tutte le sue proprietà,
che includono la cartella di savataggio, il nome e il tipo ecc,
direttamente nel tag "files" che diventa l'array contenitore di tutti gli allegati.
Ciascun allegato sarà un oggetto composto dal suo contenuto e dalle sue proprietà.
*/

// Esempio di RECORD TYPE LINE ID
/*
{
"addressbook":"label",
"submachine":"subsidiary",
"recmachcustrecord_nexil_eleinv_customer":"custrecord_nexil_eleinv_paofficeaddr"
}
*/