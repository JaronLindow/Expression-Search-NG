"use strict";

// Using a closure to not leak anything but the API to the outside world.
(function (exports) {

  var { ExtensionCommon } = ChromeUtils.importESModule(
    "resource://gre/modules/ExtensionCommon.sys.mjs"
  );;

  var { ExtensionUtils } = ChromeUtils.importESModule(
    "resource:///modules/ExtensionUtils.sys.mjs"
  );
  var { ExtensionError } = ExtensionUtils;

  var { ExtensionSupport } = ChromeUtils.importESModule(
    "resource:///modules/ExtensionSupport.sys.mjs"
  );



  var { ExtensionParent } = ChromeUtils.importESModule(
    "resource://gre/modules/ExtensionParent.sys.mjs"
  );
  var extension = ExtensionParent.GlobalManager.getExtension("expressionsearch@opto.one");
  var query = "?" + extension.manifest.version;


  var { QuickFilterManager } = ChromeUtils.importESModule(
    "resource:///modules/QuickFilterManager.sys.mjs"
  );

  var resourceUrl = {
    register(customNamespace, extension, folder) {
      const resProto = Cc[
        "@mozilla.org/network/protocol;1?name=resource"
      ].getService(Ci.nsISubstitutingProtocolHandler);

      if (resProto.hasSubstitution(customNamespace)) {
        throw new ExtensionError(
          `There is already a resource:// url for the namespace "${customNamespace}"`
        );
      }

      let uri = Services.io.newURI(
        folder || ".",
        null,
        extension.rootURI
      );
      resProto.setSubstitutionWithFlags(
        customNamespace,
        uri,
        resProto.ALLOW_CONTENT_ACCESS
      );
    },

    unloadAllModules(customNamespace) {
      for (let module of Cu.loadedModules) {
        let [schema, , namespace] = module.split("/");
        if (
          schema == "resource:" &&
          customNamespace.toLowerCase() == namespace.toLowerCase()
        ) {
          console.log("Unloading module", module);
          Cu.unload(module);
        }
      }
    },

    unregister(customNamespace) {
      const resProto = Cc[
        "@mozilla.org/network/protocol;1?name=resource"
      ].getService(Ci.nsISubstitutingProtocolHandler);
      console.log("Unloading namespace", customNamespace);
      resProto.setSubstitution(customNamespace, null);
    },
  }

  const filtereditwinListenerId = "https://github.com/opto/expression-search-NG-filteredit-Listener";
  const searchwinListenerId = "https://github.com/opto/expression-search-NG-Listener";
  const messengerwinListenerId = "https://github.com/opto/expression-search-NG-Listener-messenger";
  const searchtabListenerId = "https://github.com/opto/expression-search-NG-tab-Listener";//not used yet
  const virtualSearchFolderListenerId = "https://github.com/opto/expression-search-NG-virtualSearchFolder-listener";//not used yet

  var sss = Cc["@mozilla.org/content/style-sheet-service;1"].getService(Ci.nsIStyleSheetService);
  var userCSS;
  var windowListenerES = null;

  var ExpressionSearch = class extends ExtensionCommon.ExtensionAPI {
    onShutdown(isAppShutdown) {
      ExtensionSupport.unregisterWindowListener(searchwinListenerId);
      ExtensionSupport.unregisterWindowListener(filtereditwinListenerId);
      //      ExtensionSupport.unregisterWindowListener(searchtabListenerId);
      //    ExtensionSupport.unregisterWindowListener(messengerwinListenerId);
      Services.wm.removeListener(windowListenerES);
      if (isAppShutdown) {
        return; // the application gets unloaded anyway
      }

      try {
        if (sss.sheetRegistered(userCSS, sss.USER_SHEET)) sss.unregisterSheet(userCSS, sss.USER_SHEET);
      } catch (err) {
        Cu.reportError(err);
      }

      let { ExpressionSearchChrome } = ChromeUtils.importESModule(
        "resource://expressionsearch/modules/ExpressionSearchChrome.sys.mjs" + query
      );

      try {
        // Unload from any existing windows
        let windows = Services.wm.getEnumerator("mail:3pane");
        //    console.log("unload windows", windows);
        while (windows.hasMoreElements()) {
          let domWindow = windows.getNext();
          // unLoad() knows if the window need unloading or not.
          //102        ExpressionSearchChrome.unLoad(domWindow);
          // 2026-12-29 - every mail tab, not only the first: each one may have a moved bar to put back
          for (let info of domWindow.gTabmail.tabInfo) {
            if (info.mode.name != "mail3PaneTab") continue;
            try {
              ExpressionSearchChrome.unLoad(info.chromeBrowser.contentWindow);
            } catch (err) {
              Cu.reportError(err);
            }
          }
        }
        ExpressionSearchChrome.cleanupPrefs();
      } catch (err) {
        Cu.reportError(err);
      }

      Services.strings.flushBundles();
      QuickFilterManager.killFilter("expression-search-filter");

      // Unload all modules which have been loaded with our resource:// url.
      resourceUrl.unloadAllModules("expressionsearch");

      // Unregister our resource:// url.
      resourceUrl.unregister("expressionsearch");

      Services.obs.notifyObservers(null, "startupcache-invalidate", null);
      Services.obs.notifyObservers(null, "chrome-flush-caches", null);
      //  console.log("Expression Search / Google Mail UI shutdown");
    }

    getAPI(context) {
      return {
        ExpressionSearch: {
          init() {
            console.log("Expression Search / Google Mail UI startup...");
            resourceUrl.register("expressionsearch", context.extension);

            userCSS = Services.io.newURI("resource://expressionsearch/skin/overlay.css", null, null);
            let wind = Services.wm.getMostRecentWindow("mail:3pane");
            // let { xnote } = ChromeUtils.import("resource://expressionsearch/modules/xnotestore.jsm");

            if (typeof (wind) != "undefined") {
              let prefersDarkMode = wind.matchMedia("(prefers-color-scheme:dark)").matches; //  in  91:    -moz-toolbar-prefers-color-scheme:dark
              //   console.log("dark", prefersDarkMode);
              if (prefersDarkMode)
                userCSS = Services.io.newURI("resource://expressionsearch/skin/overlaydark.css", null, null);
              else
                userCSS = Services.io.newURI("resource://expressionsearch/skin/overlay.css", null, null);
            }
            else userCSS = Services.io.newURI("resource://expressionsearch/skin/overlay.css", null, null);
            /**/
            // install userCSS, works for all document like userChrome.css, see https://developer.mozilla.org/en/docs/Using_the_Stylesheet_Service
            // validator warnings on the below line, ignore it
            if (!sss.sheetRegistered(userCSS, sss.USER_SHEET)) {
              sss.loadAndRegisterSheet(userCSS, sss.USER_SHEET); // will be unregister when shutdown
            }


            //use  wm to register listener
            windowListenerES = {
              onOpenWindow: function (aWindow) {
                // Wait for the window to finish loading
                let domWindow = aWindow.QueryInterface(Ci.nsIInterfaceRequestor).getInterface(Ci.nsIDOMWindowInternal || Ci.nsIDOMWindow);
                domWindow.addEventListener("DOMContentLoaded", function (event) {
                  //error          domWindow.removeEventListener("DOMContentLoaded", arguments.callee, false); //this removes this load function from the window
                  //window has now loaded now do stuff to it
                  //as example this will add a function to listen to tab select and will fire alert in that window

                  //         console.log("new wnd, DomCloaded", event);
                  let wtype1 = event.originalTarget.documentElement;
                  let wtype = wtype1.getAttribute("windowtype");
                  //         console.log("wt", wtype);
                  let { ExpressionSearchChrome } = ChromeUtils.importESModule(
                    "resource://expressionsearch/modules/ExpressionSearchChrome.sys.mjs" + query
                  );
                  if (wtype == "mail:3pane" && ExpressionSearchChrome.filterAdded) {
                    QuickFilterManager.killFilter("expression-search-filter");
                    QuickFilterManager.killFilter("expression-search-unreplied");
                    //           let { ExpressionSearchChrome } = ChromeUtils.import("resource://expressionsearch/modules/ExpressionSearchChrome.jsm");
                    ExpressionSearchChrome.filterAdded = false;


                    //            console.log("killed DOMCload");
                    //          let windowtype=  win.document.documentElement.getAttribute('windowtype')
                  }
                  /*          if (domWindow.gBrowser && domWindow.gBrowser.tabContainer) {
                              domWindow.gBrowser.tabContainer.addEventListener('TabSelect', function () {
                                  domWindow.alert('tab was selected')
                              }, false);
                          }
                          */
                }, false);
              },
              onCloseWindow: function (aWindow) { },
              onWindowTitleChange: function (aWindow, aTitle) { }
            };

            //to register
            Services.wm.addListener(windowListenerES);

            //register listener for main window. does NOT alays work
            /*   
            ExtensionSupport.registerWindowListener(messengerwinListenerId, {
              chromeURLs: [
                "chrome://messenger/content/messenger.xhtml",
              ],
              onLoadWindow: function (window) {
        
//                console.log("load messenger");
              QuickFilterManager.killFilter("expression-search-filter");
                let { ExpressionSearchChrome } = ChromeUtils.import("resource://expressionsearch/modules/ExpressionSearchChrome.jsm");
                ExpressionSearchChrome.filterAdded = false;
     
        
  //              console.log("killed");
        
              }
            }
          
        
            );
        
      */

            //register listener and logic to inject edit field for custom terms into searchWidget



            ExtensionSupport.registerWindowListener(filtereditwinListenerId, {
              chromeURLs: [
                "chrome://messenger/content/FilterEditor.xhtml"
              ],


              changeToInp: function (el) {
                let realWin = el.documentGlobal ? el.documentGlobal :
                  el.ownerGlobal;

                var inp = realWin.document.createElement('input');
                //                console.log("el", el, el.value);
                if (el.getAttribute("value")) inp.setAttribute('value', el.getAttribute("value")); //inp.value = el.value;
                inp.classList.add("input-inline", "search-value-input");
                // inp.setAttribute('type', 'text');
                //inp.setAttribute('id', "something");//el.getAttribute('id'));
                inp.setAttribute('searchAttribute', el.getAttribute("searchAttribute")); //equiv to searchdialog
                inp.addEventListener("input", (ev) => {
                  //     console.log("ev", el, inp);
                  el.setAttribute("value", inp.value);
                }, false);
                if (el.children.length == 0) el.appendChild(inp);
              },


              onLoadWindow: async function (window) {
                //       console.log("FilterEdit opened", window);
                //      xnote.XNotesInstalled = await ExpressionSearchCommon.notifyBackground({ command: "XNotesInstalled" });
                //      xnote.BookmarksInstalled = await ExpressionSearchCommon.notifyBackground({ command: "BookmarksInstalled" });
                //   console.log("XNotesInstalled", xnote.XNotesInstalled, "BM", xnote.BookmarksInstalled);
                //      if (xnote.XNotesInstalled) xnote.notes = await ExpressionSearchCommon.notifyBackground({ command: "getAllXNotes" });
                //      if (xnote.BookmarksInstalled) xnote.bookmarks = await ExpressionSearchCommon.notifyBackground({ command: "getAllBookmarks" });
                // Select the node that will be observed for mutations
                let termList = window.document.querySelector("#searchTermList")
                // Options for the observer (which mutations to observe)
                //                console.log("termlist", termList);
                let tterms = termList.querySelectorAll('[searchAttribute^="expressionsearch"]');
                //                 console.log("termlist2", tterms);
                for (let i = 0; i < tterms.length; i++) {
                  this.changeToInp(tterms[i]);
                };
                let config = { attributes: true, childList: true, subtree: true };

                // Callback function to execute when mutations are observed
                let callback = (mutationList, observer) => {
                  for (let mutation of mutationList) {
                    if (mutation.type === 'childList') {
                      //                     console.log('A child node has been added or removed.');
                    } else if ((mutation.type === 'attributes') && (mutation.attributeName == "searchAttribute")) {
                      //            console.log(`The ${mutation.attributeName} attribute was modified.`, mutation, mutation.target.getAttribute("searchAttribute"));
                      //       let nn = window.document.querySelector('[searchAttribute="https://github.com/opto/expression-search-NG-Listener"]');
                      //        console.log("node", nn);
                      //  if ((mutation.target.nodeName == "input")  && (mutation.target.getAttribute("searchAttribute")!="experiment@sample.extensions.thunderbird.net#implTerm"))  mutation.target.parentNode.removeChild(mutation.target);



                      if ((mutation.target.nodeName == "hbox") && (mutation.target.getAttribute("searchAttribute").startsWith("expressionsearch"))) this.changeToInp(mutation.target);



                    }
                  }

                };

                // Create an observer instance linked to the callback function
                let observer = new window.MutationObserver(callback);

                // Start observing the target node for configured mutations
                observer.observe(termList, config);

              },
            });


            ExtensionSupport.registerWindowListener(searchwinListenerId, {
              chromeURLs: [
                "chrome://messenger/content/SearchDialog.xhtml",
              ],


              changeToInp: function (el) {
                let realWin = el.documentGlobal ? el.documentGlobal :
                  el.ownerGlobal;

                var inp = realWin.document.createElement('input');
                inp.classList.add("input-inline", "search-value-input");
                // inp.setAttribute('type', 'text');
                //inp.setAttribute('id', "something");//el.getAttribute('id'));
                inp.setAttribute('searchAttribute', el.getAttribute("searchAttribute"));
                inp.addEventListener("input", (ev) => {
                  //     console.log("ev", el, inp);
                  el.setAttribute("value", inp.value);
                }, false);
                if (el.children.length == 0) el.appendChild(inp);
              },


              onLoadWindow: async function (window) {
                //      console.log("Search opened", window);
                //      xnote.XNotesInstalled = await ExpressionSearchCommon.notifyBackground({ command: "XNotesInstalled" });
                //      xnote.BookmarksInstalled = await ExpressionSearchCommon.notifyBackground({ command: "BookmarksInstalled" });
                //   console.log("XNotesInstalled", xnote.XNotesInstalled, "BM", xnote.BookmarksInstalled);
                //      if (xnote.XNotesInstalled) xnote.notes = await ExpressionSearchCommon.notifyBackground({ command: "getAllXNotes" });
                //      if (xnote.BookmarksInstalled) xnote.bookmarks = await ExpressionSearchCommon.notifyBackground({ command: "getAllBookmarks" });
                // Select the node that will be observed for mutations
                let termList = window.document.querySelector("#searchTermList")
                // Options for the observer (which mutations to observe)
                let config = { attributes: true, childList: true, subtree: true };

                // Callback function to execute when mutations are observed
                let callback = (mutationList, observer) => {
                  for (let mutation of mutationList) {
                    if (mutation.type === 'childList') {
                      //       console.log('A child node has been added or removed.');
                    } else if ((mutation.type === 'attributes') && (mutation.attributeName == "searchAttribute")) {
                      //            console.log(`The ${mutation.attributeName} attribute was modified.`, mutation, mutation.target.getAttribute("searchAttribute"));
                      //       let nn = window.document.querySelector('[searchAttribute="https://github.com/opto/expression-search-NG-Listener"]');
                      //        console.log("node", nn);
                      //  if ((mutation.target.nodeName == "input")  && (mutation.target.getAttribute("searchAttribute")!="experiment@sample.extensions.thunderbird.net#implTerm"))  mutation.target.parentNode.removeChild(mutation.target);



                      if ((mutation.target.nodeName == "hbox") && (mutation.target.getAttribute("searchAttribute").startsWith("expressionsearch"))) this.changeToInp(mutation.target);



                    }
                  }

                };

                // Create an observer instance linked to the callback function
                let observer = new window.MutationObserver(callback);

                // Start observing the target node for configured mutations
                observer.observe(termList, config);

              },
            });

            ExtensionSupport.registerWindowListener(virtualSearchFolderListenerId, {
              chromeURLs: [
                "chrome://messenger/content/virtualFolderProperties.xhtml",
              ],


              changeToInp: function (el) {
                let realWin = el.documentGlobal ? el.documentGlobal :
                  el.ownerGlobal;

                var inp = realWin.document.createElement('input');
                //                console.log("el", el, el.value);
                if (el.getAttribute("value")) inp.setAttribute('value', el.getAttribute("value")); //inp.value = el.value;
                inp.classList.add("input-inline", "search-value-input");
                // inp.setAttribute('type', 'text');
                //inp.setAttribute('id', "something");//el.getAttribute('id'));
                inp.setAttribute('searchAttribute', el.getAttribute("searchAttribute"));
                inp.addEventListener("input", (ev) => {
                  //     console.log("ev", el, inp);
                  el.setAttribute("value", inp.value);
                }, false);
                if (el.children.length == 0) el.appendChild(inp);
              },


              onLoadWindow: async function (window) {
                //      console.log("Search opened", window);
                //      xnote.XNotesInstalled = await ExpressionSearchCommon.notifyBackground({ command: "XNotesInstalled" });
                //      xnote.BookmarksInstalled = await ExpressionSearchCommon.notifyBackground({ command: "BookmarksInstalled" });
                //   console.log("XNotesInstalled", xnote.XNotesInstalled, "BM", xnote.BookmarksInstalled);
                //      if (xnote.XNotesInstalled) xnote.notes = await ExpressionSearchCommon.notifyBackground({ command: "getAllXNotes" });
                //      if (xnote.BookmarksInstalled) xnote.bookmarks = await ExpressionSearchCommon.notifyBackground({ command: "getAllBookmarks" });
                // Select the node that will be observed for mutations
                //               let termList = window.document.querySelector("#searchTermList")
                // Options for the observer (which mutations to observe)

                let termList = window.document.querySelector("#searchTermList")
                // Options for the observer (which mutations to observe)
                //                console.log("termlist", termList);
                let tterms = termList.querySelectorAll('[searchAttribute^="expressionsearch"]');
                //                 console.log("termlist2", tterms);
                for (let i = 0; i < tterms.length; i++) {
                  this.changeToInp(tterms[i]);
                };


                let config = { attributes: true, childList: true, subtree: true };

                // Callback function to execute when mutations are observed
                let callback = (mutationList, observer) => {
                  for (let mutation of mutationList) {
                    if (mutation.type === 'childList') {
                      //       console.log('A child node has been added or removed.');
                    } else if ((mutation.type === 'attributes') && (mutation.attributeName == "searchAttribute")) {
                      //            console.log(`The ${mutation.attributeName} attribute was modified.`, mutation, mutation.target.getAttribute("searchAttribute"));
                      //       let nn = window.document.querySelector('[searchAttribute="https://github.com/opto/expression-search-NG-Listener"]');
                      //        console.log("node", nn);
                      //  if ((mutation.target.nodeName == "input")  && (mutation.target.getAttribute("searchAttribute")!="experiment@sample.extensions.thunderbird.net#implTerm"))  mutation.target.parentNode.removeChild(mutation.target);



                      if ((mutation.target.nodeName == "hbox") && (mutation.target.getAttribute("searchAttribute").startsWith("expressionsearch"))) this.changeToInp(mutation.target);



                    }
                  }

                };

                // Create an observer instance linked to the callback function
                let observer = new window.MutationObserver(callback);

                // Start observing the target node for configured mutations
                observer.observe(termList, config);

              },
            });

            /*
                        ExtensionSupport.registerWindowListener(searchtabListenerId, {
                          chromeURLs: [
                            "chrome://messenger/content/SearchDialog.xhtml",
                          ],
            
            
                          changeToInp: function (el) {
                            var inp = el.ownerGlobal.document.createElement('input');
                            inp.classList.add("input-inline", "search-value-input");
                            // inp.setAttribute('type', 'text');
                            //inp.setAttribute('id', "something");//el.getAttribute('id'));
                            inp.setAttribute('searchAttribute', el.getAttribute("searchAttribute"));
                            inp.addEventListener("input", (ev) => {
                              //     console.log("ev", el, inp);
                              el.setAttribute("value", inp.value);
                            }, false);
                            if (el.children.length == 0) el.appendChild(inp);
                          },
            
            
                          onLoadWindow: async function (window) {
                            //      console.log("Search opened", window);
                            //      xnote.XNotesInstalled = await ExpressionSearchCommon.notifyBackground({ command: "XNotesInstalled" });
                            //      xnote.BookmarksInstalled = await ExpressionSearchCommon.notifyBackground({ command: "BookmarksInstalled" });
                            //   console.log("XNotesInstalled", xnote.XNotesInstalled, "BM", xnote.BookmarksInstalled);
                            //      if (xnote.XNotesInstalled) xnote.notes = await ExpressionSearchCommon.notifyBackground({ command: "getAllXNotes" });
                            //      if (xnote.BookmarksInstalled) xnote.bookmarks = await ExpressionSearchCommon.notifyBackground({ command: "getAllBookmarks" });
                            // Select the node that will be observed for mutations
                            let termList = window.document.querySelector("#searchTermList")
                            // Options for the observer (which mutations to observe)
                            let config = { attributes: true, childList: true, subtree: true };
            
                            // Callback function to execute when mutations are observed
                            let callback = (mutationList, observer) => {
                              for (let mutation of mutationList) {
                                if (mutation.type === 'childList') {
                                  //       console.log('A child node has been added or removed.');
                                } else if ((mutation.type === 'attributes') && (mutation.attributeName == "searchAttribute")) {
                                  //            console.log(`The ${mutation.attributeName} attribute was modified.`, mutation, mutation.target.getAttribute("searchAttribute"));
                                  //       let nn = window.document.querySelector('[searchAttribute="https://github.com/opto/expression-search-NG-Listener"]');
                                  //        console.log("node", nn);
                                  //  if ((mutation.target.nodeName == "input")  && (mutation.target.getAttribute("searchAttribute")!="experiment@sample.extensions.thunderbird.net#implTerm"))  mutation.target.parentNode.removeChild(mutation.target);
            
            
            
                                  if ((mutation.target.nodeName == "hbox") && (mutation.target.getAttribute("searchAttribute").startsWith("expressionsearch"))) this.changeToInp(mutation.target);
            
            
            
                                }
                              }
            
                            };
            
                            // Create an observer instance linked to the callback function
                            let observer = new window.MutationObserver(callback);
            
                            // Start observing the target node for configured mutations
                            observer.observe(termList, config);
            
                          },
                        });
            */
          },

          initPrefs: async function () {
            let { ExpressionSearchChrome } = ChromeUtils.importESModule(
              "resource://expressionsearch/modules/ExpressionSearchChrome.sys.mjs" + query
            );
            ExpressionSearchChrome.initPrefs();
          },
          getNotes: async function () {
            let { ExpressionSearchChrome } = ChromeUtils.importESModule(
              "resource://expressionsearch/modules/ExpressionSearchChrome.sys.mjs" + query
            );
            ExpressionSearchChrome.getNotes();
          },
          scrollMessageList: async function (windowId, upDown, select) {
            let { ExpressionSearchChrome } = ChromeUtils.importESModule(
              "resource://expressionsearch/modules/ExpressionSearchChrome.sys.mjs" + query
            );
            let domWindow = Services.wm.getMostRecentWindow("mail:3pane");// context.extension.windowManager.get(windowId).window;
            let about3Pane = domWindow.gTabmail.currentAbout3Pane;
            //console.log("domw", domWindow, about3Pane);
            //debugger;

            ExpressionSearchChrome.selectNextOrPreviousMessage(about3Pane, upDown, select);
          },
          setSearchValue: async function (searchValue) {
            //var { MailServices } = ChromeUtils.import("resource:///modules/MailServices.jsm");
            //            console.log("setSearchValue", searchValue);
            //            debugger;
            let wind = Services.wm.getMostRecentWindow("mail:3pane");
            let about3Pane = wind.gTabmail.currentAbout3Pane;
            let i = 0;
            let { ExpressionSearchChrome } = ChromeUtils.importESModule(
              "resource://expressionsearch/modules/ExpressionSearchChrome.sys.mjs" + query
            );
            let searchbox = about3Pane.document.getElementById(ExpressionSearchChrome.textBoxDomId);//"qfb-qs-textbox");
            // 2026-12-29 - the next line read "about3Pane.QuickFilterBar.filterer.clear()" and always threw
            // (the object is quickFilterBar), so an empty value did nothing. Keep that outcome without the error:
            // a working clear() here would wipe every quick filter (Unread, Tags, the pin) on each folder change.
            if (!searchbox || searchValue == "") return;
            searchbox.overrideSearchTerm(searchValue);
            about3Pane.quickFilterBar.reflectFiltererState();//no filtername to update "expression-search-filter" and normal filter
            about3Pane.quickFilterBar.updateSearch();

            //          searchbox.focus();
            //            searchbox.doCommand();
            //TB115
            /*         if () {
                      ;
                    };
                    if (wind) {
                      //let sBox = wind.document.getElementById("expression-search-textbox");
                      //sBox.value = "t:kbue s:cha";//searchValue;
                      //console.log("wind", wind, wind.QuickFilterBarMuxer.maybeActiveFilterer);
                      let filterer = wind.QuickFilterBarMuxer.activeFilterer;
                      //let QFM = wind.QuickFilterManager;
                      //console.log("after qfb2", MailServices.filters.getCustomTerm("expressionsearch#attachmentNameOrType"), filterer, QFM);
                      wind.QuickFilterManager.getDefaultValues();
                      filterer.filterValues["expression-search-filter"].text = searchValue;
                      wind.QuickFilterBarMuxer.deferredUpdateSearch();
                      wind.QuickFilterBarMuxer.reflectFiltererState(
                        filterer,
                        wind.gFolderDisplay
                      );
          
                    };
          */

          },
          initWindow: async function (windowId) {
            //        console.log("initwindow");
            let { ExpressionSearchChrome } = ChromeUtils.importESModule(
              "resource://expressionsearch/modules/ExpressionSearchChrome.sys.mjs" + query
            );
            let domWindow = context.extension.windowManager.get(windowId).window;
            //          console.log("initwindow", domWindow);
            let wnd3pn = domWindow.gTabmail?.tabInfo?.find(
              t => t.mode.name == "mail3PaneTab"
            ).chromeBrowser.contentWindow;
            //                     console.log("initwindow", domWindow, wnd3pn);
            //102         ExpressionSearchChrome.Load(domWindow);
            if (wnd3pn) ExpressionSearchChrome.Load(wnd3pn);
            //         console.log("initwindow");

          },



          showVirtualFolderSearchBtn: async function (tabId, show) {
            //        console.log("setXNoteInstalled", installed);
            let tabObject = context.extension.tabManager.get(tabId);
            let realTab = tabObject.nativeTab;
            let tabAbout3pane = realTab.chromeBrowser.contentWindow;
            let btn = tabAbout3pane.document.getElementById("virtfolderdlgbtn");
            btn.hidden = !show;

          },


          setXNoteInstalled: async function (installed) {
//                    console.log("setXNoteInstalled", installed);
            let { xnote } = ChromeUtils.importESModule(
              "resource://expressionsearch/modules/xnotestore.sys.mjs" + query
            );;
            let { ExpressionSearchChrome } = ChromeUtils.importESModule(
              "resource://expressionsearch/modules/ExpressionSearchChrome.sys.mjs" + query
            );
            if (installed) {
              xnote.XNotesInstalled = true;
//              console.log("ES", ExpressionSearchChrome, ExpressionSearchChrome.isXNoteInstalled);
              await ExpressionSearchChrome.isXNoteInstalled();
            }
            else {
              xnote.XNotesInstalled = false;

            };
            xnote.XNotesInstalled = installed;

          },


          insertSearchbox: async function (tabId) {
            //        console.log("initwindow");
            let { ExpressionSearchChrome } = ChromeUtils.importESModule(
              "resource://expressionsearch/modules/ExpressionSearchChrome.sys.mjs" + query
            );
            let tabObject = context.extension.tabManager.get(tabId);
            let realTab = tabObject.nativeTab;
            let tabAbout3pane = realTab.chromeBrowser.contentWindow;
            let exprSearchBox = tabAbout3pane.document.getElementById(ExpressionSearchChrome.textBoxDomId);
            //       console.log("tab", tabId, exprSearchBox, realTab, tabAbout3pane);
            if (!exprSearchBox) {
              //         console.log("no exp search box");
              ExpressionSearchChrome.LoadTab(tabAbout3pane);
              //            ExpressionSearchChrome.initSearchInput.apply(ExpressionSearchChrome, [tabAbout3pane]);
              let exprSearchBox = tabAbout3pane.document.getElementById(ExpressionSearchChrome.textBoxDomId);
              //            console.log("tabNew", tabId, exprSearchBox, realTab, tabAbout3pane);

            };


          },


          addExpressionSearchFilter: function () {
            //the filters are global, not im about:3pane
            //            console.log("QFM", QuickFilterManager, QuickFilterManager.filterDefs);
            //  if (!ExpressionSearchChrome.filterAdded) {
            let { ExpressionSearchFilter } = ChromeUtils.importESModule(
              "resource://expressionsearch/modules/ExpressionSearchFilter.sys.mjs" + query
            );


            QuickFilterManager.defineFilter(ExpressionSearchFilter);
            QuickFilterManager.textBoxDomId = ExpressionSearchFilter.domId;
            //ExpressionSearchChrome.filterAdded = true;
            //  };

          },

          initTab: async function (windowId) {
            //        console.log("initwindow");
            let { ExpressionSearchChrome } = ChromeUtils.importESModule(
              "resource://expressionsearch/modules/ExpressionSearchChrome.sys.mjs" + query
            );
            let domWindow = context.extension.windowManager.get(windowId).window;
            /*
              let wnd3pn = domWindow.gTabmail?.tabInfo?.find(
                t => t.mode.name == "mail3PaneTab"
              ).chromeBrowser.contentWindow;
              */
            //            console.log("initTab", domWindow); //, wnd3pn);
            //102         
            let wnd3pn = domWindow.gTabmail.currentAbout3Pane;
            //         console.log("initTab", domWindow, wnd3pn);
            //       ExpressionSearchChrome.LoadTab(wnd3pn);
            //ExpressionSearchChrome.loadInto3paneTab(domWindow);

          },
          setSearchValueIfSticky: async function (lastSearchvalue) {
            //                     console.log("setSearchValueIfSticky", lastSearchvalue, this);
            let wind = Services.wm.getMostRecentWindow("mail:3pane");
            let about3Pane = wind.gTabmail.currentAbout3Pane;
            let stickyButton = about3Pane.document.getElementById("qfb-sticky");
            let sticky = stickyButton.getAttribute("aria-pressed");
            //                      console.log("new folder", stickyButton , sticky, lastSearchvalue);
            let { ExpressionSearchFilter } = ChromeUtils.importESModule(
              "resource://expressionsearch/modules/ExpressionSearchFilter.sys.mjs" + query
            );
            //  debugger;
            if (sticky == "true") {
              this.setSearchValue(lastSearchvalue);
            };

          },

          loadAnotherTab: async function (tabId) {
            //        console.log("loadAnotherTab");
            let { ExpressionSearchChrome } = ChromeUtils.importESModule(
              "resource://expressionsearch/modules/ExpressionSearchChrome.sys.mjs" + query
            );
            //          let domWindow = context.extension.windowManager.get(windowId).window;
            /*
              let wnd3pn = domWindow.gTabmail?.tabInfo?.find(
                t => t.mode.name == "mail3PaneTab"
              ).chromeBrowser.contentWindow;
              */
            //            console.log("initTab", domWindow); //, wnd3pn);
            //102         
            //          let wnd3pn = domWindow.gTabmail.currentAbout3Pane;
            //         console.log("initTab", domWindow, wnd3pn);
            let tabObject = context.extension.tabManager.get(tabId);
            let realTab = tabObject.nativeTab;
            let tabAbout3pane = realTab.chromeBrowser.contentWindow;
            ExpressionSearchChrome.LoadTab(tabAbout3pane);//(wnd3pn);
            //ExpressionSearchChrome.loadInto3paneTab(domWindow);
            // ExpressionSearchChrome.Load(wnd3pn);

          },


          initAnotherTab: async function (windowId) {
            //        console.log("initwindow");
            let { ExpressionSearchChrome } = ChromeUtils.importESModule(
              "resource://expressionsearch/modules/ExpressionSearchChrome.sys.mjs" + query
            );
            let domWindow = context.extension.windowManager.get(windowId).window;
            /*
              let wnd3pn = domWindow.gTabmail?.tabInfo?.find(
                t => t.mode.name == "mail3PaneTab"
              ).chromeBrowser.contentWindow;
              */
            //            console.log("initTab", domWindow); //, wnd3pn);
            //102         
            let wnd3pn = domWindow.gTabmail.currentAbout3Pane;
            //!! killfilters
            //!! remove searchbox
            //Normal start without toolbar and definefilters/bindUI

            //         console.log("initTab", domWindow, wnd3pn);
            //       ExpressionSearchChrome.LoadTab(wnd3pn);
            //ExpressionSearchChrome.loadInto3paneTab(domWindow);

          }


        },
      };
    }
  };

  // Export the api by assigning in to the exports parameter of the anonymous
  // closure function, which is the global this.
  exports.ExpressionSearch = ExpressionSearch;

})(this)