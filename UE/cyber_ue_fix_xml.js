/**
 * @NApiVersion 2.1
 * @NScriptType UserEventScript
 */
define(['N/log', 'N/xml', 'N/record', 'N/file', 'N/search'],
    /**
     * @param {log} log
     * @param {xml} xml
     * @param {record} record
     */
    (log, xml, record, file, search) => {
        function getFileFolderPath(fileId) {
            var fileModule = require('N/file');
            var folderModule = require('N/search');
            try {
                // Load the file object
                var fileObj = fileModule.load({ id: fileId });
                var folderId = fileObj.folder;
                var pathParts = [];
                // Traverse up the folder tree
                while (folderId) {
                    var folderLookup = folderModule.lookupFields({
                        type: 'folder',
                        id: folderId,
                        columns: ['name', 'parent']
                    });
                    pathParts.unshift(folderLookup.name);
                    folderId = folderLookup.parent && folderLookup.parent.length > 0 ? folderLookup.parent[0].value : null;
                }
                // Prepend root slash
                return '/' + pathParts.join('/');
            } catch (e) {
                log.error({
                    title: 'Error getting file folder path',
                    details: e.message
                });
                return null;
            }
        }

        function extractAndCleanXmlTagValues(xmlString, arrCaratteriDaRimuovere) {
            var xmlDoc = xml.Parser.fromString({ text: xmlString });
            var values = [];

            // Funzione ricorsiva per attraversare tutti i nodi
            function traverse(node) {
                if (node.nodeType === xml.NodeType.ELEMENT_NODE) {
                    // Se il nodo ha figli, continua la ricorsione
                    if (node.childNodes && node.childNodes.length > 0) {
                        for (var i = 0; i < node.childNodes.length; i++) {
                            traverse(node.childNodes[i]);
                        }
                    }
                } else if (node.nodeType === xml.NodeType.TEXT_NODE) {
                    var value = node.nodeValue || '';
                    // Rimuovi i caratteri non consentiti
                    arrCaratteriDaRimuovere.forEach(function (carattere) {
                        value = value.replace(new RegExp(escapeRegExp(carattere), 'g'), '');
                    });
                    // Aggiungi solo se non vuoto dopo la pulizia
                    if (value.trim() !== '') {
                        values.push(value);
                    }
                }
            }

            traverse(xmlDoc.documentElement);
            return values;
        }

        function cleanXmlTextNodes(node, arrCaratteriDaRimuovere) {
            if (node.nodeType === xml.NodeType.ELEMENT_NODE && node.childNodes) {
                for (var i = 0; i < node.childNodes.length; i++) {
                    cleanXmlTextNodes(node.childNodes[i], arrCaratteriDaRimuovere);
                }
            } else if (node.nodeType === xml.NodeType.TEXT_NODE) {
                var value = node.nodeValue || '';
                arrCaratteriDaRimuovere.forEach(function (carattere) {
                    value = value.replace(new RegExp(escapeRegExp(carattere), 'g'), '');
                });
                node.nodeValue = value;
            }
        }

        function escapeRegExp(string) {
            return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        }
        /**
         * Defines the function definition that is executed before record is loaded.
         * @param {Object} scriptContext
         * @param {Record} scriptContext.newRecord - New record
         * @param {string} scriptContext.type - Trigger type; use values from the context.UserEventType enum
         * @param {Form} scriptContext.form - Current form
         * @param {ServletRequest} scriptContext.request - HTTP request information sent from the browser for a client action only.
         * @since 2015.2
         */
        const beforeLoad = (scriptContext) => {

        };

        /**
         * Defines the function definition that is executed before record is submitted.
         * @param {Object} scriptContext
         * @param {Record} scriptContext.newRecord - New record
         * @param {Record} scriptContext.oldRecord - Old record
         * @param {string} scriptContext.type - Trigger type; use values from the context.UserEventType enum
         * @since 2015.2
         */
        const beforeSubmit = (scriptContext) => {

        };

        /**
         * Defines the function definition that is executed after record is submitted.
         * @param {Object} scriptContext
         * @param {Record} scriptContext.newRecord - New record
         * @param {Record} scriptContext.oldRecord - Old record
         * @param {string} scriptContext.type - Trigger type; use values from the context.UserEventType enum
         * @since 2015.2
         */
        const afterSubmit = (scriptContext) => {
            var newRec = scriptContext.newRecord;
            //get record id
            var recordId = newRec.id;
            log.debug({
                title: 'Record ID',
                details: recordId
            });
            var idXml = newRec.getValue({ fieldId: 'custrecord_2663_file_ref' });
            log.debug({
                title: 'XML Content Before Processing',
                details: idXml
            });
            // Apro il file xml che ha come id il campo 'custrecord_2663_file_ref'
            var xmlContent = '';
            if (idXml) {
                try {
                    var fileObj = file.load({ id: idXml });
                    xmlContent = fileObj.getContents();
                } catch (e) {
                    log.error({
                        title: 'File Load Error',
                        details: e.message
                    });
                }
            } else {
                log.error({
                    title: 'No XML File Reference',
                    details: 'The field custrecord_2663_file_ref is empty.'
                });
            }
            if (xmlContent) {
                try {
                    // Parse the XML content using NetSuite's xml.Parser
                    var xmlDoc = xml.Parser.fromString({ text: xmlContent });
                    log.debug({
                        title: 'XML Document Parsed',
                        details: JSON.stringify(xmlDoc)
                    });
                    // Optionally, you can manipulate xmlDoc here if needed

                    // Convert XML back to string
                    var xmlString = xml.Parser.toString({ document: xmlDoc });

                    // Example: log the processed XML string
                    log.debug({
                        title: 'XML Content Processed',
                        details: xmlString
                    });
                    var arrCaratteriDaRimuovere = ['@', '#', '%', '&', '*', '{', '}', '[', ']', '<', '>', '\\', '^', '~', '|', '"', "'", '€', '§', '£', '¤', '©', '®','+amp;'];

                    // Dopo aver fatto il parsing:
                    cleanXmlTextNodes(xmlDoc.documentElement, arrCaratteriDaRimuovere);
                    var xmlStringPulito = xml.Parser.toString({ document: xmlDoc });
                    log.debug({
                        title: 'XML Content ripulito',
                        details: xmlStringPulito
                    });
                    // Crea un nuovo file con il contenuto ripulito
                    var newFile = file.create({
                        name: fileObj.name, // stesso nome del file originale
                        fileType: fileObj.fileType,
                        contents: xmlStringPulito,
                        folder: fileObj.folder,
                        encoding: file.Encoding.UTF_8
                    });
                    var newFileId = newFile.save();
                    log.debug({
                        title: 'New File Created',
                        details: 'New file created with ID: ' + newFileId
                    });
                    // ricarico lo stesso record (ridicolo ma in NetSuite funziona così)
                    var sameRec = record.load({
                        type: newRec.type,
                        id: recordId
                    });
                    
                    // Aggiorna il record con il nuovo file
                    sameRec.setValue({
                        fieldId: 'custrecord_2663_file_ref',
                        value: newFileId
                    });
                    sameRec.save();
                    log.debug('record salvato');

                } catch (e) {
                    log.error({
                        title: 'XML Parsing Error',
                        details: e.message
                    });
                }
            }
        };

        return {
            beforeLoad,
            beforeSubmit,
            afterSubmit
        };
    });


//     - @ chiocciola
// - # cancelletto
// - % percentuale
// - & e commerciale
// - * asterisco
// - { } parentesi graffe
// - [ ] parentesi quadre
// - < > minore/maggiore
// - \ barra inversa (backslash)
// - ^ accento circonflesso
// - ~ tilde
// - | barra verticale
// - " doppi apici
// - ' apice singolo (può dipendere dalla banca)
// - euro simbolo euro (spesso non accettato nei vecchi sistemi)
// - §, £, ¤ simboli monetari non standard
// - ©, ®, (marchio) simboli di copyright o marchio
// - emoji o emoticon
