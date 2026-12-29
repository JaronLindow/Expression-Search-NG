// Original by Ken Mixter for GMailUI, which is "GMailUI is completely free to use as you wish."
// Opera Wang, 2010/1/15
//  MPL 2.0
//Changes for TB 78-128+ (c) by Klaus Buecher/opto 2020-2024

"use strict";

//var EXPORTED_SYMBOLS = ["ExpressionSearchChrome"];



var { ExtensionParent } = ChromeUtils.importESModule("resource://gre/modules/ExtensionParent.sys.mjs");

var extension = ExtensionParent.GlobalManager.getExtension("expressionsearch@opto.one");

var query = "?" + extension.manifest.version;

var { xnote } = ChromeUtils.importESModule(
  "resource://expressionsearch/modules/xnotestore.sys.mjs" + query
);;


//detect XNote, get notes
async function isXNoteInstalled() {
  xnote.XNotesInstalled = await ExpressionSearchCommon.notifyBackground({ command: "XNotesInstalled" });
  xnote.BookmarksInstalled = await ExpressionSearchCommon.notifyBackground({ command: "BookmarksInstalled" });
  //   console.log("XNotesInstalled", xnote.XNotesInstalled, "BM", xnote.BookmarksInstalled);
  if (xnote.XNotesInstalled) xnote.notes = await ExpressionSearchCommon.notifyBackground({ command: "getAllXNotes" });
  if (xnote.BookmarksInstalled) xnote.bookmarks = await ExpressionSearchCommon.notifyBackground({ command: "getAllBookmarks" });
};


const XULNS = 'http://www.mozilla.org/keymaster/gatekeeper/there.is.only.xul';
const statusbarIconID = "expression-search-status-bar";
const statusbarIconSrc = 'resource://expressionsearch/skin/statusbar_icon.png';
const popupsetID = "expressionSearch-statusbar-popup";
const contextMenuID = "expression-search-context-menu";
const tooltipId = "expression-search-tooltip";

/* https://bugzilla.mozilla.org/show_bug.cgi?id=1383215#c24
There are two ways that we currently support packaging omnijar:
1) Separate JAR files for toolkit (GRE) content and app-specific content.
2) One JAR file containing both app-specific and toolkit content.
 
Firefox uses the former (but used to use the latter), and Thunderbird uses the latter.
In case 2, resource:/// and resource://gre/ point to the same place, so it's technically possible to refer to app or toolkit content by two separate URLs,
and it's easy to carelessly use the wrong one. We had a bunch of these issues (especially with add-ons) when we switched layouts.
 
But the code that's using resource://gre/ URLs for app content, or vice versa, is still technically wrong. */

/*
 * NEXT STEPS FOR CONVERSION:
 *  - remove AOP: hook into the functions directly, or rethink if it is needed,
 *    some actions have been moved to unLoad() and refreshFilterBar() already
 * 
 *  - move status bar popup into a action_popup, which should eliminate 
 *    ExpressionSearchCommon.jsm and NotifyTools
 *  
 *  - migrate prefs to local storage
 * 
 *  - once a quicker search is available and there is an API to load a list of
 *    messages into the view (custom search results), add a own, dedicated button
 *    and no longer manipulate the existing quick search button and perform all
 *    actions via API
 */

// for hook functions for attachment search
//!!!!!
var { SearchSpec } = ChromeUtils.importESModule("resource:///modules/SearchSpec.sys.mjs");

var { MailServices } = ChromeUtils.importESModule("resource:///modules/MailServices.sys.mjs");

var { MailUtils } = ChromeUtils.importESModule("resource:///modules/MailUtils.sys.mjs");

//!!!!!
var { clearTimeout, setTimeout } = ChromeUtils.importESModule("resource://gre/modules/Timer.sys.mjs");
//!!!!!
var { VirtualFolderHelper } = ChromeUtils.importESModule("resource:///modules/VirtualFolderWrapper.sys.mjs");

var { GlodaUtils } = ChromeUtils.importESModule("resource:///modules/gloda/GlodaUtils.sys.mjs");


// XXX we need to know whether the gloda indexer is enabled for upsell reasons,
// but this should really just be exposed on the main Gloda public interface.
var { GlodaIndexer } = ChromeUtils.importESModule(
  "resource:///modules/gloda/GlodaIndexer.sys.mjs"
);

/////////////

//!!!!!
var { GlodaMsgSearcher } = ChromeUtils.importESModule(
  "resource:///modules/gloda/GlodaMsgSearcher.sys.mjs"
);



/*
var FUZZSCORE_TIMESTAMP_FACTOR = 1000 * 1000 * 60 * 60 * 24 * 7;

var RANK_USAGE = "glodaRank(matchinfo(messagesText), 1.0, 2.0, 2.0, 1.5, 1.5)";

var DASCORE =
  "(((" +
  RANK_USAGE +
  " + messages.notability) * " +
  FUZZSCORE_TIMESTAMP_FACTOR +
  ") + messages.date)";


var { GlodaMsgSearcher } = ChromeUtils.import(
  "resource:///modules/gloda/GlodaMsgSearcher.jsm"
);

var NUEVO_FULLTEXT_SQL1 =
  "SELECT messages.*, messagesText.*, offsets(messagesText) AS osets " +
  "FROM messagesText, messages " +
  "WHERE" +
  " messagesText GLOB ?1 " +
  " AND messagesText.docid IN (" +
  "SELECT docid " +
  "FROM messagesText JOIN messages ON messagesText.docid = messages.id " +
  "WHERE messagesText GLOB ?1 " +
  "ORDER BY " +
  DASCORE +
  " DESC " +
  "LIMIT ?2" +
  " )" +
  " AND messages.id = messagesText.docid " +
  " AND +messages.deleted = 0" +
  " AND +messages.folderID IS NOT NULL" +
  " AND +messages.messageKey IS NOT NULL";

  GlodaMsgSearcher.old_buildFulltextQuery = GlodaMsgSearcher.buildFulltextQuery;
   

  GlodaMsgSearcher.buildFulltextQuery = function() {
    let query = Gloda.newQuery(GlodaConstants.NOUN_MESSAGE, {
      noMagic: true,
      explicitSQL: NUEVO_FULLTEXT_SQL1,
      limitClauseAlreadyIncluded: true,
      // osets is 0-based column number 14 (volatile to column changes)
      // save the offset column for extra analysis
      stashColumns: [14],
    });

    let fulltextQueryString = "";

    for (let [iTerm, term] of this.fulltextTerms.entries()) {
      if (iTerm) {
        fulltextQueryString += this.andTerms ? " " : " OR ";
      }

      // Put our term in quotes.  This is needed for the tokenizer to be able
      //  to do useful things.  The exception is people clever enough to use
      //  NEAR.
      if (/^NEAR(\/\d+)?$/.test(term)) {
        fulltextQueryString += term;
      } else if (term.length == 1 && term.charCodeAt(0) >= 0x2000) {
        // This is a single-character CJK search query, so add a wildcard.
        // Our tokenizer treats anything at/above 0x2000 as CJK for now.
        fulltextQueryString += term + "*";
      } else if (
        (term.length == 2 &&
          term.charCodeAt(0) >= 0x2000 &&
          term.charCodeAt(1) >= 0x2000) ||
        term.length >= 3
      ) {
        fulltextQueryString += '"' + term + '"';
      }
    }

    query.fulltextMatches(fulltextQueryString);
    query.limit(this.retrievalLimit);

    return query;
  };
   */



//!!!!!
/*
var { QuickFilterManager } = ChromeUtils.import ?  ChromeUtils.import("resource:///modules/QuickFilterManager.jsm")
:   ChromeUtils.importESModule(
  "resource:///modules/QuickFilterManager.sys.mjs"
);
*/
var {
  MessageTextFilter,
  QuickFilterManager,
  QuickFilterSearchListener,
  QuickFilterState,
} = ChromeUtils.importESModule(
  "resource:///modules/QuickFilterManager.sys.mjs"
);


var { ExpressionSearchLog } = ChromeUtils.importESModule(
  "resource://expressionsearch/modules/ExpressionSearchLog.sys.mjs" + query
);


var {
  ExpressionSearchComputeExpression,
  ExpressionSearchExprToStringInfix,
  ExpressionSearchTokens
} = ChromeUtils.importESModule(
  "resource://expressionsearch/modules/gmailuiParse.sys.mjs" + query
);

var { ExpressionSearchAOP } = ChromeUtils.importESModule(
  "resource://expressionsearch/modules/ExpressionSearchAOP.sys.mjs" + query
);


var { ExpressionSearchCommon } = ChromeUtils.importESModule(
  "resource://expressionsearch/modules/ExpressionSearchCommon.sys.mjs" + query
);


isXNoteInstalled();


function waitForElement(selector, document) {
  //  console.log("waitForElem");
  return new Promise(resolve => {
    if (document.querySelector(selector)) {
      //      console.log("found:", selector);
      return resolve(document.querySelector(selector));
    }

    let observer = new MutationObserver(mutations => {
      if (document.querySelector(selector)) {
        //       console.log("found:", selector);
        observer.disconnect();
        resolve(document.querySelector(selector));
      }
    });

    // If you get "parameter 1 is not of type 'Node'" error, see https://stackoverflow.com/a/77855838/492336
    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  });
};


export var ExpressionSearchChrome = {
  // if last key is Enter
  isEnter: 0,
  hookedGlobalFunctions: [],
  three_panes: [], // 3pane windows

  needMoveId: "quickFilterBarContainer",//102"quick-filter-bar-main-bar",
  originalFilterId: "qfb-qs-textbox",
  textBoxDomId: "expression-search-textbox",

  dlgNode: null,

  prefs: null, // preference object
  options: {}, // preference strings


  isXNoteInstalled: async function () {
    await isXNoteInstalled();
  },

  // https://bugzilla.mozilla.org/show_bug.cgi?id=1413413 Remove support for extensions having their own prefs file
  setDefaultPrefs: function () {
    let branch = Services.prefs.getDefaultBranch("");
    let prefLoaderScope = {
      pref: function (key, val) {
        switch (typeof val) {
          case "boolean":
            branch.setBoolPref(key, val);
            break;
          case "number":
            branch.setIntPref(key, val);
            break;
          case "string": // default don't have complex values, only empty or simple strings
            branch.setStringPref(key, val);
            break;
        }
      }
    };
    let uri = Services.io.newURI("resource://expressionsearch/modules/defaults.js");
    try {
      Services.scriptloader.loadSubScript(uri.spec, prefLoaderScope, "UTF-8");

    } catch (err) {
      ExpressionSearchLog.logException(err);
    }
  },

  initPrefs: function () {
    this.setDefaultPrefs();
    this.prefs = Services.prefs.getBranch("extensions.expressionsearch.");
    this.prefs.addObserver("", this, false);
    ["hide_normal_filer", "act_as_normal_filter", "reuse_existing_folder", "load_virtual_folder_in_tab", "show_history", "history_left", "history_top", "select_msg_on_enter", "move2bar", "search_timeout",
      "results_label_size", "showbuttonlabel", "statusbar_info_showtime", "statusbar_info_hidetime", "c2s_enableCtrl", "c2s_enableShift", "c2s_enableCtrlReplace",
      "c2s_enableShiftReplace", "c2s_regexpMatch", "c2s_regexpReplace", "c2s_removeDomainName", "installed_version", "enable_statusbar_info", "enable_verbose_info"].forEach(function (key) {
        try {
          ExpressionSearchChrome.observe('', 'nsPref:changed', key); // we fake one
        } catch (err) {
          ExpressionSearchLog.logException(err);
        }
      });
  },

  cleanupPrefs: function () {
    ExpressionSearchLog.info("ExpressionSearchChrome cleanup");
    this.prefs.removeObserver("", ExpressionSearchChrome);
    this.hookedGlobalFunctions.forEach(hooked => hooked.unweave());
    ExpressionSearchLog.info("Expression Search: cleanup done");
  },

  // get called when event occurs with our perf branch
  observe: function (subject, topic, data) {
    if (topic != "nsPref:changed") {
      return;
    }
    switch (data) {
      case "hide_normal_filer":
      case "act_as_normal_filter":
      case "reuse_existing_folder":
      case "load_virtual_folder_in_tab":
      case "select_msg_on_enter":
      case "c2s_enableCtrl":
      case "c2s_enableShift":
      case "c2s_enableCtrlReplace":
      case "c2s_enableShiftReplace":
      case "c2s_removeDomainName":
      case "enable_statusbar_info":
      case "enable_verbose_info":
      case "show_history":
        this.options[data] = this.prefs.getBoolPref(data);
        break;
      case "move2bar": // 0:keep, 1:toolbar, 2:menubar 3: tabbar
      case "showbuttonlabel": // 0:auto 1:force show 2:force hide 3:hide label & button
      case "statusbar_info_showtime":
      case "statusbar_info_hidetime":
      case "results_label_size": // 0: hide when on filter bar and vertical layout , 1: show 2: hide
      case "search_timeout":
      case "history_left":
      case "history_top":
        this.options[data] = this.prefs.getIntPref(data);
        break;
      case "c2s_regexpMatch":
      case "c2s_regexpReplace":
      case "installed_version":
      case "virtual_folder_path":
        this.options[data] = this.prefs.getStringPref(data);
        break;
      default:
        ExpressionSearchLog.log("Unknown perf key:" + data, "Error", 1);
        break;
    }
    if (data == 'enable_verbose_info') ExpressionSearchLog.setVerbose(this.options.enable_verbose_info);
    if (['hide_normal_filer', 'move2bar', 'showbuttonlabel', 'enable_verbose_info', "results_label_size"].includes(data)) {
      this.three_panes.forEach(win => this.refreshFilterBar(win));
    }

    if (data == 'search_timeout') {
      this.three_panes.forEach(win => this.setSearchTimeout(win));
    }
  },




  initFunctionHook: function (win) {
    if (typeof (win.QuickFilterBarMuxer) == 'undefined' || typeof (win.QuickFilterBarMuxer.reflectFiltererState) == 'undefined') return;

    win._expression_search.hookedFunctions.push(ExpressionSearchAOP.around(
      {
        target: win.QuickFilterBarMuxer,
        method: 'reflectFiltererState'
      },
      function (invocation) {
        let show = (ExpressionSearchChrome.options.move2bar == 0 || !ExpressionSearchChrome.options.hide_normal_filer);
        let hasFilter = typeof (this.maybeActiveFilterer) == 'object';
        let aFilterer = invocation.arguments[0];
        // filter bar not need show, so hide mainbar(in refreshFilterBar) and show quick filter bar
        if (!show && !aFilterer.visible && hasFilter) aFilterer.visible = true;
        return invocation.proceed();
      }
    )[0]);

    // onMakeActive && onTabSwitched: show or hide the buttons & search box
    win._expression_search.hookedFunctions.push(ExpressionSearchAOP.around(
      {
        target: win.QuickFilterBarMuxer,
        method: 'onMakeActive'
      },
      function (invocation) {
        let aFolderDisplay = invocation.arguments[0];
        let tab = aFolderDisplay._tabInfo;
        let appropriate = ("quickFilter" in tab._ext) && aFolderDisplay.displayedFolder && !aFolderDisplay.displayedFolder.isServer;
        win.document.getElementById(ExpressionSearchChrome.needMoveId).style.visibility = appropriate ? 'visible' : 'hidden';
        win.document.getElementById("qfb-results-label").style.visibility = appropriate ? 'visible' : 'hidden';
        return invocation.proceed();
      }
    )[0]);

    win._expression_search.hookedFunctions.push(ExpressionSearchAOP.before({ target: win.QuickFilterBarMuxer, method: 'onTabSwitched' }, function () {
      let filterer = this.maybeActiveFilterer;
      // filterer means if the tab can use quick filter
      // filterer.visible means if the quick search bar is visible
      win.document.getElementById(ExpressionSearchChrome.needMoveId).style.visibility = filterer /*&& filterer.visible*/ ? 'visible' : 'hidden';
      win.document.getElementById("qfb-results-label").style.visibility = filterer /*&& filterer.visible*/ ? 'visible' : 'hidden';
    })[0]);

    // hook _flattenGroupifyTerms to avoid being flatten
    if (!ExpressionSearchChrome.hookedGlobalFunctions.length) {
      ExpressionSearchChrome.hookedGlobalFunctions.push(ExpressionSearchAOP.around(
        {
          target: SearchSpec.prototype,
          method: '_flattenGroupifyTerms'
        },
        function (invocation) {
          let aTerms = invocation.arguments[0];
          let aCloneTerms = invocation.arguments[1];
          let topWin = Services.wm.getMostRecentWindow("mail:3pane");
          let aNode = topWin.document.getElementById(ExpressionSearchChrome.textBoxDomId);
          if (!aNode || !aNode.value) return invocation.proceed();
          let outTerms = aCloneTerms ? [] : aTerms;
          let term;
          if (aCloneTerms) {
            for (term of fixIterator(aTerms, Ci.nsIMsgSearchTerm)) {
              let cloneTerm = this.session.createTerm();
              cloneTerm.attrib = term.attrib;
              cloneTerm.value = term.value;
              cloneTerm.arbitraryHeader = term.arbitraryHeader;
              cloneTerm.hdrProperty = term.hdrProperty;
              cloneTerm.customId = term.customId;
              cloneTerm.op = term.op;
              cloneTerm.booleanAnd = term.booleanAnd;
              cloneTerm.matchAll = term.matchAll;
              cloneTerm.beginsGrouping = term.beginsGrouping;
              cloneTerm.endsGrouping = term.endsGrouping;
              term = cloneTerm;
              outTerms.push(term);
            }
          }
          return outTerms;
        }
      )[0]);
    }

    // for results label to show correct colour by copy filterActive attribute from quick-filter-bar to qfb-results-label, and set colour in overlay.css
    win._expression_search.hookedFunctions.push(ExpressionSearchAOP.after({ target: win.QuickFilterBarMuxer, method: 'reflectFiltererResults' }, function (result) {
      let qfb = win.document.getElementById("quick-filter-bar");
      let resultsLabel = win.document.getElementById("qfb-results-label");
      if (qfb && resultsLabel) {
        resultsLabel.setAttribute("filterActive", qfb.getAttribute("filterActive") || '');
      }
      return result;
    })[0]);

  },

  registerCallback(win) {
    this.three_panes.push(win);
  },

  unLoad: function (win) {
    console.log("ESChrome unload");
    //debugger;
    if (typeof (win._expression_search) == 'undefined') {
      return;
    }

    try {
      //console.log("ExpressionSearchChrome unLoad Monkeypatches");
      ExpressionSearchLog.info("ExpressionSearchChrome unLoad Monkeypatches");
      let tabWin = win.browsingContext.topChromeWindow;
      let tabmail = tabWin.document.getElementById("tabmail");

      //      tabmail.openTab = win._expression_search.Monkeypatches["openTab"];
      //    mainWnd.MsgOpenNewTabForFolders = win._expression_search.Monkeypatches["MsgOpenNewTabForFolders"];
      //    win.commandController._callbackCommands.cmd_openConversation = win._expression_search.Monkeypatches["cmd_openConversation"];
    }
    catch (ev) { };
    ExpressionSearchLog.info("ExpressionSearchChrome unLoad() from window");

    let me = ExpressionSearchChrome;
    if (me.helpTimer > 0) {
      clearTimeout(me.helpTimer);
      me.helpTimer = 0;
    }

    let index = me.three_panes.indexOf(win);
    if (index >= 0) me.three_panes.splice(index, 1);
    let threadPane = win.document.getElementById("threadTree");
    if (threadPane && threadPane.removeEventListener) { // 2026-12-29 - was RemoveEventListener: never ran
      threadPane.removeEventListener("contextmenu", me.onContextMenu, true);
    }
    win._expression_search.hookedFunctions.forEach(hooked => hooked.unweave());
    // 2026-12-29 - put a moved quick filter bar back into the mail pane before the clean-up below
    try {
      me.applyHideAll(win.document, true); // 2026-12-29 - show the pin, drop-down and filter buttons again
      let moved = win.document.getElementById(me.needMoveId);
      let home = win.document._expression_search_home;
      if (moved && home && moved.ownerDocument != win.document) {
        home.parent.insertBefore(moved, home.next && home.next.parentNode == home.parent ? home.next : null);
      }
      let qfb = win.document.getElementById('quick-filter-bar');
      if (qfb) qfb.classList.remove('resetHeight');
      if (!moved || moved.ownerDocument == win.document) { // keep the lookup when the bar could not be put back
        me.removeMovedLookup(win.document);
        delete win.document._expression_search_home;
      }
    } catch (err) {
      ExpressionSearchLog.logException(err);
    }
    let doc = win.document;
    //  console.log("nodes", win._expression_search.createdElements);
    for (let node of win._expression_search.createdElements) {
      //     console.log("remove node", node);
      if (typeof (node) == 'string') node = doc.getElementById(node);
      if (node) {
        ExpressionSearchLog.info("removed node", (node.id ? node.id : node));
        node.remove();
      }
    }

    //102   win.document.getElementById('qfb-show-filter-bar').hidden = false;  //threadPaneQuickFilterButton
    win.document.getElementById('threadPaneQuickFilterButton').hidden = false;  //threadPaneQuickFilterButton
    win.document.getElementById('qfb-qs-textbox').style.display = "";
    delete win._expression_search;
  },

  refreshFilterBar: function (win) {
    let document = win.document;
    let QuickFilterBarMuxer = win.QuickFilterBarMuxer;
    //thunderbird-private-tabmail-buttons
    //  qfb-show-filter-bar  : document.getElementById("qfb-show-filter-bar").checked = aFilterer.visible;

    //quick-filter-bar
    //  quick-filter-bar-main-bar
    //    qfb-sticky qfb-filter-label [quick-filter-bar-collapsible-buttons] [100 results] [search filter]
    //  quick-filter-bar-expando
    //    quick-filter-bar-tab-bar : it's taG bar
    //    quick-filter-bar-filter-text-bar.collapsed=(aFilterValue.text == null);
    //QuickFilterState.visible

    //QuickFilterBarMuxer
    //  onMakeActive for qfb-show-filter-bar visiable
    //  reflectFiltererState for qfb-show-filter-bar checked
    let filterNode = document.getElementById(this.originalFilterId);
    if (filterNode && filterNode.style) {
      filterNode.style.display = this.options.hide_normal_filer ? 'none' : '';
      filterNode.setAttribute('width', this.options.move2bar == 0 ? 100 : 320);
      filterNode.setAttribute('minwidth', this.options.move2bar == 0 ? 80 : 280);
    }
    if (filterNode && ExpressionSearchChrome.options.hide_normal_filer) // hide normal filter, so reset it
      ;  //  filterNode.value = '';  //128??

    // move expression search box along with other buttons to dest position
    if (this.options.move2bar != win._expression_search.savedPosition) {
      win._expression_search.savedPosition = this.options.move2bar;
      let dest = 'quick-filter-bar';
      let qfb = document.getElementById(dest);
      if (this.options.move2bar) qfb.classList.add('resetHeight'); // hide the qfb bar when move the elements to other places
      else qfb.classList.remove('resetHeight');

      let reference = null;
      let win1 = Services.wm.getMostRecentWindow("mail:3pane");
      let doc = win1.document;
      //  let status_bar = doc.getElementById('status-bar');
      //102     let showFilterBarButton = document.getElementById('qfb-show-filter-bar');//threadPaneQuickFilterButton
      let showFilterBarButton = document.getElementById('threadPaneQuickFilterButton');//threadPaneQuickFilterButton
      if (this.options.move2bar == 0) {
        reference = document.getElementById("quick-filter-bar-expando");
        showFilterBarButton.hidden = false;
      } else if (this.options.move2bar == 1) {
        dest = 'unifiedToolbarContainer';  //was  'mail-bar3';
        //102 reference = showFilterBarButton;
        reference = doc.getElementById('unifiedToolbar');
        //     console.log("unif", reference);
        showFilterBarButton.hidden = true;
      } else if (this.options.move2bar == 2) {
        dest = 'toolbar-menubar';
        showFilterBarButton.hidden = true;
      } else if (this.options.move2bar == 3) {
        dest = 'tabs-toolbar';
        reference = document.getElementById('tabbar-toolbar');
        showFilterBarButton.hidden = true;
      }
      // 2026-12-29 - the bar leaves the mail pane's document here. Thunderbird and this
      // add-on look its parts up by id in the mail pane's document; those lookups came back empty, the
      // filter was never connected and typing a search did nothing. Remember where the bar came from,
      // let the mail pane's document also find ids inside the moved bar, and put the bar back for option 0.
      // The place the bar came from is kept on the document itself: it has to outlive win._expression_search.
      let needMove = document.getElementById(ExpressionSearchChrome.needMoveId);
      let done = false;
      try {
        if (needMove && this.options.move2bar == 0) {
          let home = document._expression_search_home;
          if (home && needMove.ownerDocument != document) {
            let next = home.next && home.next.parentNode == home.parent ? home.next : null;
            home.parent.insertBefore(needMove, next);
          }
          if (needMove.ownerDocument == document) ExpressionSearchChrome.removeMovedLookup(document);
          done = true;
        } else if (needMove) {
          let toolbar = doc.getElementById(dest);
          if (toolbar) {
            if (!document._expression_search_home && needMove.ownerDocument == document) {
              document._expression_search_home = { parent: needMove.parentNode, next: needMove.nextSibling };
            }
            if (reference && reference.parentNode != toolbar) reference = null;
            toolbar.insertBefore(needMove, reference);
            ExpressionSearchChrome.installMovedLookup(document, needMove);
            done = true;
          }
        }
      } catch (err) {
        ExpressionSearchLog.logException(err);
      }
      if (!done && this.options.move2bar != 0 && needMove && needMove.ownerDocument == document) {
        // the bar could not be moved: show it in its own place again, so searching still works
        qfb.classList.remove('resetHeight');
        if (showFilterBarButton) showFilterBarButton.hidden = false;
        win._expression_search.savedPosition = 0;
        console.error("Expression Search: the search box could not be moved to '" + dest + "' and stays in the quick filter bar. "
          + "To stop this message, choose the quick filter bar as the box position in the add-on's options.");
      }
      // 2026-12-29 - verbose option: where the bar ended up
      ExpressionSearchLog.info("box position option", this.options.move2bar, done ? "applied;" : "NOT applied;", "the bar is in",
        needMove ? (needMove.ownerDocument == document ? "the mail pane" : "the main window") : "no document (bar not found)");
    }

    let spacer = document.getElementById('qfb-filter-bar-spacer');
    if (spacer) {
      spacer.setAttribute('minwidth', 0);
      if (this.options.move2bar == 0) {
        spacer.setAttribute('flex', '2000');
        spacer.style.flex = '2000 1';
      } else {
        spacer.removeAttribute('flex');
        spacer.style.flex = '1 2000 auto';
      }
    }

    let resultsLabel = document.getElementById("qfb-results-label");
    if (resultsLabel) {
      if (typeof (resultsLabel._saved_minWidth) == 'undefined') resultsLabel._saved_minWidth = resultsLabel.getAttribute('minwidth') || 1;
      let layout = Services.prefs.getIntPref("mail.pane_config.dynamic");
      let minWidth = (this.options.results_label_size == 2 || (this.options.results_label_size == 0 && this.options.move2bar == 0 && layout == win.kVerticalMailLayout)) ? 0 : resultsLabel._saved_minWidth;
      resultsLabel.setAttribute('minwidth', minWidth);
      if (minWidth == 0) delete resultsLabel.style.width;
      if (spacer) {
        if (minWidth == 0) spacer.style.width = "1px";
        else spacer.style.width = "15px";
      }
    }
    //115 gone: quick-filter-bar-collapsible-buttons
    let collapsible = document.getElementById('quick-filter-bar-collapsible-buttons');
    if (collapsible && collapsible.classList) {
      collapsible.classList.remove("hidelabel");
      collapsible.classList.remove("showlabel");
      collapsible.classList.remove("hideall");
      if (spacer) spacer.classList.remove("hideall");
      if (this.options.showbuttonlabel == 1) {
        collapsible.classList.add("showlabel");
      } else if (this.options.showbuttonlabel == 2) {
        collapsible.classList.add("hidelabel");
      } else if (this.options.showbuttonlabel == 3) {
        collapsible.classList.add("hideall");
        if (spacer) spacer.classList.add("hideall");
      } else if (this.options.showbuttonlabel == 0) {
        // auto show/hide collapsible buttons
        if (QuickFilterBarMuxer._buttonLabelsCollapsed) {
          QuickFilterBarMuxer._minExpandedBarWidth = 0; // let it re-calculate the min expanded bar width because we changed the layout
          QuickFilterBarMuxer.onWindowResize.apply(QuickFilterBarMuxer);
        } else {
          let quickFilterBarBox = document.getElementById("quick-filter-bar-main-bar");
          if (quickFilterBarBox && quickFilterBarBox.clientWidth < quickFilterBarBox.scrollWidth) {
            QuickFilterBarMuxer.onOverflow.apply(QuickFilterBarMuxer);
          }
        }
      }
    }
    this.applyHideAll(document);
  },

  // 2026-12-29 - "Hide icons & labels" (showbuttonlabel 3) did nothing since the id
  // quick-filter-bar-collapsible-buttons went away in Thunderbird 115. It hides the filter buttons again.
  // With the bar moved to the main window it also hides the pin and the drop-down and puts the rest in one
  // row: the moved bar is a block there and took three rows of the toolbar (pin / search box / buttons).
  // With reset = true (unload) everything set here is cleared.
  applyHideAll: function (document, reset) {
    try {
      let bar = document.getElementById(ExpressionSearchChrome.needMoveId);
      if (!bar || !bar.style) return;
      let hideAll = !reset && ExpressionSearchChrome.options.showbuttonlabel == 3;
      let compact = hideAll && bar.ownerDocument != document;
      let group = bar.querySelector('.quickFilterButtons');
      if (group) group.style.display = hideAll ? 'none' : '';
      for (let id of ['qfb-sticky', 'qfd-dropdown']) {
        let node = bar.querySelector('#' + id);
        if (node) node.style.display = compact ? 'none' : '';
      }
      bar.style.display = compact ? 'flex' : '';
      bar.style.alignItems = compact ? 'center' : '';
      bar.style.gap = compact ? '6px' : '';
      bar.style.flex = compact ? '0 0 auto' : ''; // keep the width below: the toolbar would shrink it to the minimum
      let box = bar.querySelector('#' + ExpressionSearchChrome.textBoxDomId);
      if (box) {
        box.style.width = compact ? 'clamp(280px, 30vw, 480px)' : '';
        box.style.flex = compact ? '0 0 auto' : ''; // the add-on's own sheet gives the box flex: 1, which would replace the width
      }
      ExpressionSearchLog.info("hide icons & labels:", hideAll ? (compact ? "on, one row in the main window" : "on") : "off");
    } catch (err) {
      ExpressionSearchLog.logException(err);
    }
  },

  // 2026-12-29 - see refreshFilterBar: lookups by id in the mail pane's document also search
  // the quick filter bar after it was moved to the main window
  installMovedLookup: function (doc, moved) {
    if (!doc || !moved) return;
    doc._expression_search_moved = moved;
    if (doc._expression_search_getElementById) return;
    let orig = doc.getElementById;
    doc._expression_search_getElementById = orig;
    doc.getElementById = function (id) {
      let node = orig.call(doc, id);
      if (node) return node;
      try { // Thunderbird itself calls this all the time: whatever goes wrong below, give its own answer
        let bar = doc._expression_search_moved;
        if (!bar || bar.ownerDocument == doc) return node;
        if (bar.id == id) return bar;
        return bar.querySelector("#" + doc.defaultView.CSS.escape(String(id)));
      } catch (err) {
        return node;
      }
    };
  },

  removeMovedLookup: function (doc) {
    if (!doc || !doc._expression_search_getElementById) return;
    delete doc.getElementById;
    delete doc._expression_search_getElementById;
    delete doc._expression_search_moved;
  },

  // 2026-12-29 - the mail pane's window, also for an event that comes from the main window (moved bar)
  paneOf: function (win, node) {
    try {
      if (win && win.threadTree) return win;
      let tabmail = win.browsingContext.topChromeWindow.gTabmail;
      if (node) { // the mail tab whose moved bar holds this element
        for (let info of tabmail.tabInfo) {
          try {
            if (info.mode.name != "mail3PaneTab") continue;
            let bar = info.chromeBrowser.contentWindow.document._expression_search_moved;
            if (bar && bar.contains(node)) return info.chromeBrowser.contentWindow;
          } catch (err) { }
        }
      }
      let pane = tabmail.currentAbout3Pane;
      if (!pane) {
        let info = tabmail.tabInfo.find(t => t.mode.name == "mail3PaneTab");
        if (info) pane = info.chromeBrowser.contentWindow;
      }
      if (pane) return pane;
    } catch (err) { }
    return win;
  },

  // 2026-12-29 - an element of the mail pane, also when asked from the main window (moved bar)
  findInPane: function (win, id, from) {
    let node = null;
    try { node = win.document.getElementById(id); } catch (err) { }
    if (!node) {
      try {
        let pane = ExpressionSearchChrome.paneOf(win, from);
        if (pane && pane != win) node = pane.document.getElementById(id);
      } catch (err) { }
    }
    return node;
  },

  hideUpsellPanel: function (win, from) {
    // 2026-12-29 - the panel stays in the mail pane and may be missing: was "panel is null" on every key
    let panel = ExpressionSearchChrome.findInPane(win, "qfb-text-search-upsell", from);
    if (panel && panel.state == "open")
      panel.hidePopup();
  },

  helpTimer: 0,

  showHideHelp: function (win, show, line1, line2, line3, line4) {
    // debugger;
    //   console.log("showhelp()", line1, line2,line3,line4, win);
    //102   let document = win.document;
    let document = win.browsingContext.topChromeWindow.document;

    if (typeof (document) == 'undefined' || typeof (document.defaultView) == 'undefined') return;
    let tooltip = document.getElementById(tooltipId);
    let tooltip1 = document.getElementById("expression-search-tooltip-line1");
    let tooltip2 = document.getElementById("expression-search-tooltip-line2");
    let tooltip3 = document.getElementById("expression-search-tooltip-line3");
    let tooltip4 = document.getElementById("expression-search-tooltip-line4");
    let statusbaricon = document.getElementById(statusbarIconID);
    if (tooltip && tooltip1 && tooltip2 && tooltip3 && tooltip4 && statusbaricon) {
      if (typeof (line1) != 'undefined') tooltip1.textContent = line1;
      if (typeof (line2) != 'undefined') tooltip2.textContent = line2;
      if (typeof (line3) != 'undefined') tooltip3.textContent = line3;
      if (typeof (line4) != 'undefined') tooltip4.textContent = line4;
      if (!this.options.enable_statusbar_info) return;
      if (this.helpTimer > 0) {
        clearTimeout(this.helpTimer);
        this.helpTimer = 0;
      }
      let time2hide = this.options['statusbar_info_hidetime'] * 1000;
      if (show) {
        tooltip.openPopup(statusbaricon, "before_start", 0, 0, false, true, null);
        time2hide = this.options['statusbar_info_showtime'] * 1000;
        //if ( this.isFocus ) time2hide *= 2;
      }
      this.helpTimer = setTimeout(function () { tooltip.hidePopup(); }, time2hide);
    }
  },

  onTokenChange: function (event) {
    let searchValue = this.value;
    let start = searchValue.lastIndexOf(' ', this.selectionEnd > 0 ? this.selectionEnd - 1 : 0); // selectionEnd is index of the character after the selection
    //let currentString = searchValue.substring(start+1, this.selectionEnd).replace(/:.*/,'');
    let currentString = searchValue.substring(start + 1).replace(/[ :].*/, '');
    let help = ExpressionSearchTokens.mostFit(currentString);
    //   console.log("tokenchg", currentString, help);
    let term = undefined;
    if (searchValue == '') term = ' ';
    //  debugger;
    let win = ExpressionSearchChrome.getWinFromEvent(event);
    ExpressionSearchChrome.showHideHelp(win, 1, help.alias, help.info, help.matchString, term);
  },

  delayedOnSearchKeyPress: async function (event) {
    /*
        let { GlodaMsgSearcher } = ChromeUtils.import(
          "resource://expressionsearch/modules/msgSearch.jsm"
        );
    */
    //    console.log("delayedOnSearchKeyPress", event, ExpressionSearchChrome.dlgNode, this.value);
    let me = ExpressionSearchChrome;
    let win = ExpressionSearchChrome.getWinFromEvent(event);
    me.isEnter = 0;
    //    console.log(event.code);
    let searchValue = this.value; // this is aNode/my search text box, updated with event.char
    //    console.log("delsearch", this, this.value);
    if (event && (event.code == "ArrowRight") && event.ctrlKey) {
      //ExpressionSearchChrome.dlgNode.focus();
      //      ExpressionSearchChrome.dlgNode.setAttribute("open", "");  //does not update options
      ExpressionSearchChrome.createHistoryHTMLDialog(win);

      win.setTimeout(() => {
        let select = win.parent.document.getElementById("expression-search-history-select");
        select.lastFocusedElement = win.document.activeElement;
        //        console.log("opt+lastfoc", select);
        select.focus();
        select.options[0].setAttribute("select", true);
      }, 200);
      /*    */
    } else {
      ExpressionSearchChrome.dlgNode.close();
    };
    //((event.key == "h") && event.ctrlKey) ||
    if (event && ((event.code == "return") || (event.code == "enter") || (event.code == "Enter") || (event.key == "Enter") || (event.code == "NumpadEnter"))) {
      //      if ( event && ( ( event.DOM_VK_RETURN && event.keyCode==event.DOM_VK_RETURN ) || ( event.DOM_VK_ENTER && event.keyCode==event.DOM_VK_ENTER ) ) ) {
      me.isEnter = 1;
      //send searchstring into history
      let resp = ExpressionSearchCommon.notifyBackground({ command: "lastSearchvalueForHistory", lastSearchvalue: searchValue });


      //debugger;
      let panel = me.findInPane(win, "qfb-text-search-upsell", this); // 2026-12-29 - panel is in the mail pane
      if (typeof (searchValue) != 'undefined' && searchValue != '') {
        //        console.log("ES", searchValue);
        //!!!!!
        let { ExpressionSearchFilter } = ChromeUtils.importESModule(
          "resource://expressionsearch/modules/ExpressionSearchFilter.sys.mjs" + query
        );
        if (event.ctrlKey || event.metaKey) { // create quick search folder
          ExpressionSearchFilter.latchQSFolderReq = me;
          //          this._fireCommand(this);//was search-textfield
          //         this.focus();
          let searchEvent = new CustomEvent("search", {
            detail: searchValue,
            cancelable: true,
          });
          this.dispatchEvent(searchEvent);

        } else if (GlodaIndexer.enabled && ((panel && panel.state == "open") || event.shiftKey || searchValue.toLowerCase().indexOf('g:') == 0)) { // gloda
          searchValue = ExpressionSearchFilter.expression2gloda(searchValue);
          if (searchValue != '') {
            //this._fireCommand(this); // just for selection, but no use as TB will unselect it
            //102           let tabmail = win.document.getElementById("tabmail");
            let tabmail = win.browsingContext.topChromeWindow.tabmail;

            //to show as a list, we need the searchresults as finished collection, so currently await instead of listener
            //glodaList shows all occurances, glodaFacet only one per email
            //102            let coll = new win.GlodaMsgSearcher(null, searchValue).getCollection();
            let coll = new GlodaMsgSearcher(null, searchValue).getCollection();
            await new Promise(resolve => setTimeout(resolve, 500));
            //102             tabmail.openTab("glodaList", {
            //              collection: coll //new win.GlodaMsgSearcher(null, searchValue).getCollection(null, searchValue)
            //              searcher: new GlodaMsgSearcher(null, searchValue)
            //            });
            /**/
            tabmail.openTab("glodaFacet", {  //no glodaList in 115
              //              searcher: new win.GlodaMsgSearcher(null, searchValue)
              searcher: new GlodaMsgSearcher(null, searchValue)
            });

          }
        } else {
          let expression = ExpressionSearchComputeExpression(searchValue);
          if (expression.kind == 'spec' && expression.tok == 'calc') {
            me.isEnter = 0; // showCalculationResult also will select the result.
            me.showCalculationResult(win, expression);
          }
        }
      }
    } // end of IsEnter
    me.hideUpsellPanel(win, this); // hide the panel when key press
    // -- Keypresses for focus transferral

    if (event && (event.code == "ArrowDown") && !event.altKey) {
      //    if ( event && event.DOM_VK_DOWN && ( event.keyCode == event.DOM_VK_DOWN ) && !event.altKey )
      //      console.log("win-arrowdown", win);
      me.selectFirstMessage(me.paneOf(win, this), true); // 2026-12-29 - message list is in the mail pane
    }
    else if ((typeof (searchValue) == 'undefined' || searchValue == '') && event && (event.code == "Escape") && !event.altKey && !event.ctrlKey)
      //    else if ( ( typeof(searchValue) == 'undefined' || searchValue == '' ) && event && event.DOM_VK_ESCAPE && ( event.keyCode == event.DOM_VK_ESCAPE ) && !event.altKey && !event.ctrlKey )
      me.selectFirstMessage(me.paneOf(win, this)); // no select message, but select pane
    //else if (  event.altKey && ( event.ctrlKey || event.metaKey ) && event.keyCode == event.DOM_VK_LEFT ) // Ctrl + <-- not works when focus in textbox
    //115  me.back2OriginalFolder(win);
    else me.onTokenChange.apply(this, [event]);
  },

  onSearchKeyPress: function (event) {
    if ((event.key == "Enter") && event.ctrlKey) { //prevent ctrl-Enter to open new tab
      event.stopImmediatePropagation();
      event.stopPropagation();
      event.preventDefault();
      //      console.log("onSearchKeyPress");
    }
    let self = this;
    // defer the call or this.value is still the old value, not updated with event.char yet
    setTimeout(function () { ExpressionSearchChrome.delayedOnSearchKeyPress.call(self, event); }, 0);
  },

  onSearchBarBlur: function (event) {
    let win = ExpressionSearchChrome.getWinFromEvent(event);
    ExpressionSearchChrome.hideUpsellPanel(win, event.currentTarget);
    ExpressionSearchChrome.isFocus = false;
    ExpressionSearchChrome.showHideHelp(win, false);
  },

  getWinFromEvent: function (event) {
    try {
      return event.view || event.currentTarget.ownerDocument.defaultView;
    } catch (err) {
      ExpressionSearchLog.logException(err);
    }
  },

  getNotes: async function () {
    if (xnote.XNotesInstalled) xnote.notes = await ExpressionSearchCommon.notifyBackground({ command: "getAllXNotes" });
    //    console.log("get notes", xnote.notes);

  },

  insertHTMLOptionElement: function (name, doc, select) {
    let opt = doc.createElement("option");
    opt.value = name;
    opt.text = name;
    select.add(opt);
    return opt;
  },

  createHistoryHTMLDialog: async function (win) {
    let docP = win.parent.document;
    let searchHist = await ExpressionSearchCommon.notifyBackground({ command: "getSearchHistory" });
    //   console.log("Hist", searchHist);
    let opt0;
    let searchHistory = [];
    if (searchHist != null && searchHist.length > 0) searchHistory = JSON.parse(searchHist);  //searchHist;//
    //    console.log("Hist1", searchHist, searchHistory);
    let select = docP.getElementById("expression-search-history-select");
    // select.removeOptions();
    for (let i = select.length - 1; i > -1; i--) {
      select.remove(i);
    };
    ExpressionSearchChrome.insertHTMLOptionElement("Previous Searches", docP, select);
    for (let i = 1; i < searchHistory.length + 1; i++) {
      let opt = ExpressionSearchChrome.insertHTMLOptionElement(searchHistory[i - 1], docP, select);
      if (i == 0) opt0 = opt;
    };
    select.size = searchHistory.length + 2;
    if (!searchHistory.length) {
      let par = docP.getElementById("ES-HistExpl");

      if (!par) {
        par = docP.createElement("p");
        par.id = "ES-HistExpl";
        par.textContent = "Use Enter to add to history. Using history: By mouse, or Ctrl + Right arrow to enter history." +
          " Select with Enter, or left arrow to go back. Mouse hover over search field to redisplay this info." +
          " Select position of this dialog or disable history in settings.";
        select.parentElement.appendChild(par);
      };
    }
    else {
      let par = docP.getElementById("ES-HistExpl");
      if (par) par.remove();
    };
    if (!ExpressionSearchChrome.dlgNode.comingFromHistory) {
      ExpressionSearchChrome.dlgNode.setAttribute("open", "");
      ExpressionSearchChrome.dlgNode.comingFromHistory = false;//show();;
    }
    else ExpressionSearchChrome.dlgNode.comingFromHistory = false;
    // opt0.focus();//setAttribute("autofocus", "true");
    select.options.selectedIndex = 0;
    //  win.setTimeout(()=> {select.focus();}, 200);
    //    ExpressionSearchChrome.dlgNode.focus();
  },

  onSearchBarFocus: async function (event) {
    //       console.log("searchbar focus", ExpressionSearchCommon);
    ExpressionSearchChrome.dlgNode.close();

    xnote.XNotesInstalled = await ExpressionSearchCommon.notifyBackground({ command: "XNotesInstalled" });
    xnote.BookmarksInstalled = await ExpressionSearchCommon.notifyBackground({ command: "BookmarksInstalled" });
    //       console.log("XNotesInstalled", xnote.XNotesInstalled, "BM", xnote.BookmarksInstalled);
    if (xnote.XNotesInstalled) xnote.notes = await ExpressionSearchCommon.notifyBackground({ command: "getAllXNotes" });
    if (xnote.BookmarksInstalled) xnote.bookmarks = await ExpressionSearchCommon.notifyBackground({ command: "getAllBookmarks" });
    //   console.log("searchbar focus", xnote.BookmarksInstalled, xnote.XNotesInstalled, xnote.notes);

    let win = ExpressionSearchChrome.getWinFromEvent(event);
    //    console.log("dialog pos", ExpressionSearchChrome.dlgNode.defaultLeft, ExpressionSearchChrome.options["history_left"]);
    if (ExpressionSearchChrome.options["show_history"]) {
      if (ExpressionSearchChrome.options["history_left"] == -1) {
        //also set pref
        ExpressionSearchChrome.dlgNode.style.marginLeft = ExpressionSearchChrome.dlgNode.defaultLeft;//box.x + "" + box.width;//(box.right+  foldtree.width).toString() + "px";//marginRight = "14px";// dlgNode.style.left = "-600px";//box.left.toString() + "px";//"185px";//aNode.style.bottom;//clientHeight + aNode.clientTop;//"400px";
      }
      else {
        ExpressionSearchChrome.dlgNode.style.marginLeft = ExpressionSearchChrome.options["history_left"].valueOf() + "px";
        ExpressionSearchChrome.dlgNode.style.top = ExpressionSearchChrome.options["history_top"].valueOf() + "px";
        ExpressionSearchChrome.dlgNode.style.width = "450px";

      };
      ExpressionSearchChrome.createHistoryHTMLDialog(win);

    } else {
      ExpressionSearchChrome.dlgNode.close();
    };
    //ExpressionSearchChrome.dlgNode.show();
    let aNode = win.document.getElementById(ExpressionSearchChrome.textBoxDomId);
    //aNode.focus();
    //    aNode.setAttribute("placeholder", "History: use right arrow");

    if (!aNode) return;
    //115 win.QuickFilterBarMuxer ist undefined, _showFilterBar !!
    //115 this does unfocus the search field:   if (aNode.value == '' && win.quickFilterBar) win.quickFilterBar._showFilterBar(true);
    ExpressionSearchChrome.isFocus = true;
    ExpressionSearchChrome.onTokenChange.apply(aNode, [event]);
  },

  clickForVirtualFolder: function (event) {
    //prevent ctrl-Enter or click to open new tab
    event.stopImmediatePropagation();
    event.stopPropagation();
    event.preventDefault();
    let me = ExpressionSearchChrome;
    let win = ExpressionSearchChrome.getWinFromEvent(event);
    let { ExpressionSearchFilter } = ChromeUtils.importESModule(
      "resource://expressionsearch/modules/ExpressionSearchFilter.sys.mjs" + query
    );

    me.isEnter = 1;
    ExpressionSearchFilter.latchQSFolderReq = me;
    let searchValue = this.parentElement.value; // this is aNode/my search text box, updated with event.char
    let searchEvent = new CustomEvent("search", { //
      detail: searchValue,
      cancelable: true,
    });

    let sbox = this.parentNode;
    //    console.log("clickForVirtualFolder2", event, this, searchValue, sbox);
    sbox.overrideSearchTerm(searchValue);
    /*
            win.setTimeout(function (event) { sbox.dispatchEvent(searchEvent);
//              console.log("clickForVirtualFolder2",  event, this, searchValue, sbox);
             }, 0);
    */
    this.parentNode.dispatchEvent(searchEvent);
    //    console.log("clickForVirtualFolder", event, this, searchValue);

  },

  initSearchInput: function (win) {
    ExpressionSearchLog.info("initSearchInput");
    //      console.log("win", win, win.parent);
    let doc = win.document;
    let docP = win.parent.document;
    let mainBar = doc.getElementById(this.needMoveId);
    let oldTextbox = doc.getElementById(this.originalFilterId);
    if (!mainBar || !oldTextbox) {
      ExpressionSearchLog.log("Expression Search: Can't find quick filter main bar", "Error");
      return;
    }

    //code in moz-central has this without the {is: ...}
    //  let aNode = doc.createElement("search-bar", { is: "search-textbox" });
    //let aNode = doc.createElement("search-bar");//, {is: "search-textbox"});
    //    let aNode = doc.createElement("xul:search-textbox");//, {is: "search-textbox"});
    let aNode = oldTextbox.cloneNode();
    aNode.id = this.textBoxDomId;
    //    console.log("cloned searchbox", aNode);//, aNode.shadowRoot.children, aNode.root, aNode.querySelector("#search-button"));
    aNode.setAttribute("maxlength", 192);
    //??not displayed??    aNode.setAttribute("label", "Expression Search");
    //??not displayed??    aNode.setAttribute("placeholder", "Expression Search: ctrl+shift+K");
    aNode.setAttribute("width", 100);
    aNode.setAttribute("minwidth", 80);
    //    aNode.setAttribute("timeout", 1000); //!!no longer used for search-bar??
    //        aNode.setAttribute("flex", "1 !important");

    let spNode = doc.createElement("span");
    spNode.setAttribute("slot", "placeholder");
    //      spNode.setAttribute("data-l10n-id", "quick-filter-bar-search-placeholder-with-key");
    let tNode = doc.createTextNode(extension.localeData.localizeMessage("textbox.emptyText.base"));
    let tNode2 = doc.createTextNode(" + ");
    let tNode3 = doc.createTextNode(" + ");
    let kb1 = doc.createElement("kbd");
    kb1.textContent = "Ctrl"
    let kb2 = doc.createElement("kbd");
    kb2.textContent = "Shift"
    let kb3 = doc.createElement("kbd");
    kb3.textContent = "K"
        kb1.setAttribute("class", "kbd-container");
    //spNode.setHTML(extension.localeData.localizeMessage("textbox.emptyText.base") + " <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>K</kbd>");
    spNode.setAttribute("class", "kbd-container");
    spNode.appendChild(tNode);
    spNode.appendChild(kb1);
    spNode.appendChild(tNode2);
    spNode.appendChild(kb2);
    spNode.appendChild(tNode3);
    spNode.appendChild(kb3);
    aNode.appendChild(spNode);
    //cannot show <kbd>
    //     aNode.setAttribute("placeholder", extension.localeData.localizeMessage("textbox.emptyText.base") + " <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>K</kbd>");

    let imNode = doc.createElement("img");
    //    let spNode2 = doc.createElement("span");
    //    spNode2.setAttribute("slot", "search-button");
    imNode.setAttribute("data-l10n-id", "quick-filter-bar-search-button");
    imNode.setAttribute("slot", "search-button");
    imNode.setAttribute("class", "qfb-search-button-icon");
    imNode.setAttribute("src", "");
    imNode.addEventListener("click", ExpressionSearchChrome.clickForVirtualFolder);

    //    aNode.addEventListener("search", (event) => { console.log("search ev", event), true });
    //    spNode2.appendChild(imNode);//we have not yet a handler for this, normal search field calls gloda search
    aNode.appendChild(spNode);//we have not yet a handler for this, normal search field calls gloda search
    //    aNode.appendChild(spNode2);
    aNode.appendChild(imNode);//we have not yet a handler for this, normal search field calls gloda search

    //display clear in 140 
    imNode = doc.createElement("img");
    imNode.setAttribute("slot", "clear-button");
    imNode.setAttribute("class", "qfb-clear-button-icon");
    imNode.setAttribute("src", "");
    aNode.appendChild(imNode);
    //end clear 140

    imNode = doc.createElement("img");

    /* double
        imNode.setAttribute("data-l10n-id", "quick-filter-bar-search-button");
        //    imNode.setAttribute("slot", "search-button");
        imNode.setAttribute("class", "qfb-search-button-icon");
        imNode.setAttribute("src", "");
        imNode.addEventListener("click", ExpressionSearchChrome.clickForVirtualFolder);
    */

    //        spNode3.setAttribute("slot", "search-button");
    //    imNode.setAttribute("data-l10n-id", "quick-filter-bar-search-button");
    //    imNode.setAttribute("label", "adjust filters");
    //    imNode.setAttribute("class", "qfb-search-button-icon");
    let spNode3 = doc.createElement("span");
    spNode3.id = "virtfolderdlgbtn";
    spNode3.textContent = " | Virtual Search Folder: ";
    spNode3.style = "text-align:left;"
    imNode = doc.createElement("button");
    imNode.id = "filterbutton";
    imNode.type = "button";
    imNode.textContent = "adjust filters/searched folders";
    //    imNode.command = " console.log('filterbutt');folderPane.editFolder(win.gfolder);;"
    imNode.addEventListener("click", () => {
      //     console.log('filterbutt'); 
      win.folderPane.editFolder(win.gfolder);
    });
    spNode3.appendChild(imNode);

    imNode = doc.createElement("button");
    imNode.id = "folderbutton";
    imNode.type = "button";
    imNode.textContent = "adjust searched folders";

    imNode.addEventListener("click", () => {
      win.folderPane.editFolder(win.gfolder);
      //      console.log('folderbutt');
      let win1 = Services.wm.getMostRecentWindow("mailnews:virtualFolderProperties");
      //      console.log('folderbutt', win1, win1.document);
      //      win.folderPane.editFolder(win.gfolder);
    });
    //    spNode3.appendChild(imNode);

    //    imNode.setAttribute("src", "");//"resource://expressionsearch/skin/noun-text-3548024.png");
    //   imNode.addEventListener("click", ExpressionSearchChrome.clickForVirtualFolder);

    //    aNode.addEventListener("search", (event) => { console.log("search ev", event), true });
    //    spNode3.appendChild(imNode);//we have not yet a handler for this, normal search field calls gloda search

    //    aNode.addEventListener("search", (event) => { console.log("search ev", event), true });
    //    spNode2.appendChild(imNode);//we have not yet a handler for this, normal search field calls gloda search
    /**/

    /*
        aNode.setAttribute("data-l10n-id", "quick-filter-bar-search2");
        aNode.setAttribute("data-l10n-attrs", "label");
        aNode.setAttribute("aria-keyshortcuts", "Control+Shift+K");
        aNode.setAttribute("label", "Expression Search");
        aNode.setAttribute("width", 100);
        aNode.setAttribute("minwidth", 80);
    
        let spNode = doc.createElement("span");
        spNode.setAttribute("slot", "placeholder");
        spNode.setAttribute("data-l10n-id", "quick-filter-bar-search-placeholder-with-key");
        spNode.setAttribute("class", "kbd-container");
        aNode.appendChild(spNode);
    
        let imNode = doc.createElement("img");
        imNode.setAttribute("data-l10n-id", "quick-filter-bar-search-button");
        imNode.setAttribute("slot", "search-button");
        imNode.setAttribute("class", "qfb-search-button-icon");
        imNode.setAttribute("src", "");
        aNode.appendChild(imNode);
    
    
    */


    //102   aNode.setAttribute("class", "searchBox");  //themeableSearchBox
    /*
        aNode.setAttribute("class", "themeableSearchBox");  //themeableSearchBox
        aNode.setAttribute("type", "search");
    //    aNode.setAttribute("emptytextbase", extension.localeData.localizeMessage("textbox.emptyText.base"));
        aNode.setAttribute("label", extension.localeData.localizeMessage("textbox.emptyText.base"));
        aNode.setAttribute("timeout", 1000);
        aNode.setAttribute("maxlength", 2048);
        aNode.setAttribute("tooltiptext", "Use Enter to add to history. Using history: By mouse, or Ctrl + Right arrow to enter history. Select with Enter, or left arrow to go back." +
          " Select position of this dialog or disable history in settings."
        );
        aNode.setAttribute("width", 100);
        aNode.setAttribute("size", 320);
        aNode.setAttribute("maxwidth", 500);
        aNode.setAttribute("minwidth", 280);
    */
    //aNode.title = "Right arrow to enter history. Select with Enter, or left arrow to go back."
    ExpressionSearchLog.info("create box, command", aNode, oldTextbox, oldTextbox._commandHandler);
    // Is the following needed??
    // Currently not:  We create a new searchBox, but we then transfer the UI 
    //                 binding of QuickFilterManager to the new field by callling
    //                 _bindUI(). This transfers the key binding of the original
    //                 field to the new field and the #1 in the locale string 
    //                 display the current key binding.
    // aNode.onCommand = oldTextbox.onCommand;
    // aNode.setAttribute("keyLabelNonMac", "<Strg-Umschalt-L>");
    // aNode.setAttribute("keyLabelMac", "<L>");

    oldTextbox.parentNode.insertBefore(aNode, oldTextbox.nextSibling);
    //   console.log("cloned searchbox1", aNode, aNode.shadowRoot.children, aNode.root, aNode.querySelector("#search-button"),
    // aNode.shadowRoot.children[1][1], aNode.shadowRoot.children[1][1].title);
    win.setTimeout(() => {
      aNode.shadowRoot.children[1][1].title = "create virtual folder for this account";
      /*
         let   btn = doc.createElement("button");
         btn.id = "virtfoldall";
         btn.type = "button";
         btn.textContent = "create virtual folder for all accounts";
         //    imNode.command = " console.log('filterbutt');folderPane.editFolder(win.gfolder);;"
         btn.addEventListener("click", () => {
           //     console.log('filterbutt'); 
           win.folderPane.editFolder(win.gfolder);
         });
         aNode.shadowRoot.children[1][1].parent.appendChild(btn);
     */
    }, 300);
    //aNode.shadowRoot.children[1][1].nextElementSibling.title = "create virtual folder";



    let threadPaneHeaderBar = doc.getElementById("threadPaneFolderCountContainer");
    //    threadPaneHeaderBar.parentNode.insertBefore(spNode3, threadPaneHeaderBar);
    threadPaneHeaderBar.appendChild(spNode3);;
    spNode3.hidden = true;
    //        oldTextbox.parentNode.insertBefore(imNode, aNode.nextSibling);//appendChild(imNode);//

    //    console.log("ShRoo", aNode.shadowRoot, aNode);

    //prevent new submit  event to clear the input
    aNode.oldHandleEvent = aNode.handleEvent;
    aNode.handleEvent = (event) => {
      if (event.key == "Enter") return;
      if (event.type == "input") {
        //        console.log("searchInput", event);
        if (((event.inputType == "insertReplacementText") && (event.data == ""))
          || (event.inputType == "deleteContentForward") && (event.data == null)) {
          ExpressionSearchCommon.notifyBackground({ command: "lastSearchvalue", lastSearchvalue: "" });
          let oldTextBox = event.view.document.getElementById(ExpressionSearchChrome.originalFilterId);
          oldTextBox.overrideSearchTerm(""); //we may have used the original filter, reset it
          oldTextBox.reset();
        };
      };

      if (event.type != "submit") aNode.oldHandleEvent(event); return;
    };

    aNode.addEventListener("keydown", (event) => {
      if ((event.key == "Enter") && !event.ctrlKey) { event.preventDefault(); event.stopImmediatePropagation(); event.stopPropagation(); };
      if (event.key == "Escape") {
        //           clear searchvalue
        ExpressionSearchCommon.notifyBackground({ command: "lastSearchvalue", lastSearchvalue: "" });
        let oldTextBox = event.view.document.getElementById(ExpressionSearchChrome.originalFilterId);
        oldTextBox.overrideSearchTerm(""); //we may have used the original filter, reset it
        oldTextBox.reset();
      };
    });
    //    console.log("sear", aNode);
    /*
        let delCross = aNode.shadowRoot.querySelector( ".textbox-search-clear");
    //    console.log("sear2", delCross);
            delCross.addEventListener("click", (event) => {
          if (true) {
            //           clear searchvalue
            ExpressionSearchCommon.notifyBackground({ command: "lastSearchvalue", lastSearchvalue: "" });
          };
        });
    */
    let box = aNode.getBoundingClientRect();
    let foldtree = win.document.getElementById("folderTree");
    let sticky = win.document.getElementById("qfb-sticky");
    let boxs = sticky.getBoundingClientRect();
    //console.log("Pos search", box, win.document.body.getBoundingClientRect(), foldtree.getBoundingClientRect());
    //create HTML dialog for future use

    //remove, if existing
    let dlgNode = docP.getElementById("expression-search-dialog");
    if (dlgNode) dlgNode.remove();
    dlgNode = docP.createElement("dialog");
    dlgNode.id = "expression-search-dialog";
    //dlgNode.draggable = true;
    dlgNode.setAttribute("draggable", "true");

    //dlgNode.textContent = "Search History";
    //   dlgNode.setAttribute("tooltiptext", "Select with single click");
    //  oldTextbox.parentNode.insertBefore(dlgNode, oldTextbox.nextSibling);
    let secRow = docP.getElementById("searchBarTemplate");//
    //  secRow.parentNode
    dlgNode.style.top = "50px";//aNode.style.bottom;//clientHeight + aNode.clientTop;//"400px";
    dlgNode.style.fontSize = "14px";// dlgNode.style.left = "-600px";//box.left.toString() + "px";//"185px";//aNode.style.bottom;//clientHeight + aNode.clientTop;//"400px";
    //  dlgNode.style.marginLeft = "600.45px";
    let posl = box.right + boxs.width + 100 + "px"; //box.x + box.width
    //       console.log("left", posl, box.right, boxs.width);
    if (box.right == 0) posl = "600px";
    dlgNode.style.marginLeft = posl;//box.x + "" + box.width;//(box.right+  foldtree.width).toString() + "px";//marginRight = "14px";// dlgNode.style.left = "-600px";//box.left.toString() + "px";//"185px";//aNode.style.bottom;//clientHeight + aNode.clientTop;//"400px";
    dlgNode.defaultLeft = posl;
    //      dlgNode.style.marginRight = "500px";    
    //   
    //dlgNode.style.position = "absolute";
    //secRow.parentNode.
    /*
     let inpp = docP.createElement("select");
     //inpp.setAttribute("type", "text");
     inpp.setAttribute("size", "5");
     inpp.id = "diaInp";
   
     //insertBefore(dlgNode, secRow);//.appendChild(dlgNode);//
     let inppopts = docP.createElement("option");
     inppopts.value = "re";
     inpp.appendChild(inppopts);
     inppopts = docP.createElement("option");
     inppopts.value = "abd";
     inpp.appendChild(inppopts);
     //dlgNode.appendChild(inpp);
     */
    //     aNode.appendChild(dlgNode);
    //      win.document.body.appendChild(dlgNode);

    let offsetX;
    let offsetY;

    let onDragStart = function (ev) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      const rect = ev.target.getBoundingClientRect();
      //      console.log("onDragStart");
      offsetX = ev.clientX - rect.x;
      offsetY = ev.clientY - rect.y;
      //      console.log(ev, "dragstart", offsetX, offsetY);
    };


    let drop_handler = function (ev) {
      ev.preventDefault();
      //      console.log("dragend");
      /**/
      let left = parseInt(dlgNode.style.left);
      let top = parseInt(dlgNode.style.top);
      left = top = 0;
      dlgNode.style.position = 'absolute';
      dlgNode.style.left = ev.clientX - left - offsetX + 'px';
      dlgNode.style.top = ev.clientY - top - offsetY + 'px';
      //  id2.appendChild(document.getElementById("id1"));

    };

    let dragover_handler = function (ev) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      ev.dataTransfer.dropEffect = "move";
    };

    dlgNode.addEventListener("dragstart", onDragStart);
    dlgNode.addEventListener("dragover", dragover_handler);
    dlgNode.addEventListener("dragend", drop_handler);
    /**/
    docP.body.appendChild(dlgNode);
    //dlgNode.setAttribute("open", "");//!!!
    dlgNode.comingFromHistory = false;
    docP.addEventListener("click", (event) => {
      if (!event.target.closest("dialog") && !event.target.closest("search-textbox")) dlgNode.close();
    });

    let select = docP.createElement("select");
    select.id = "expression-search-history-select";
    select.style.minWidth = "80%";
    select.style.borderRadius = "4px";
    select.style.border = "2px solid black";
    select.style.overflowY = "auto";
    //      select.setAttribute("tooltiptext", "Select with single click");
    select.title = "Select with single click. Keyboard: Left arrow: return to searchbox, or accept by Enter.";
    //    select.setAttribute("autofocus", "true");
    /*
    select.onmousedown = async function (event) {
  //      console.log("sel moused", event, event.target, event.target.tagName);
    };
    */
    select.addEventListener("keydown", (event) => {
      if (event.code == "Enter") {
        //       console.log("enter in select",
        //         event.target.options.selectedIndex, event, event.target.options[event.target.options.selectedIndex].value);
        ExpressionSearchCommon.notifyBackground({ command: "insertSearchvalue", searchValue: event.target.options[event.target.options.selectedIndex].value });
        //       ExpressionSearchChrome.dlgNode.close();
        ExpressionSearchChrome.dlgNode.comingFromHistory = true;
        setTimeout(event.target.lastFocusedElement.focus, 100);;
        ExpressionSearchChrome.dlgNode.removeAttribute("open");
      };
      if (event.code == "ArrowLeft") {
        ExpressionSearchChrome.dlgNode.close();
        ExpressionSearchChrome.dlgNode.comingFromHistory = true;
        setTimeout(event.target.lastFocusedElement.focus, 100);;
      }

    });
    /*      select.onchange = async (event) => {
            event.preventDefault();
            event.stopImmediatePropagation();
  //                  console.log("change", event);
            ExpressionSearchCommon.notifyBackground({ command: "insertSearchvalue", searchValue: event.target.options[event.target.options.selectedIndex].value });
            //       ExpressionSearchChrome.dlgNode.close();
            ExpressionSearchChrome.dlgNode.comingFromHistory = true;
    //        setTimeout(event.target.parentElement.lastFocusedElement.focus, 100);;
    setTimeout(aNode.focus, 100);;
    ExpressionSearchChrome.dlgNode.removeAttribute("open");
        };
    */
    select.addEventListener("click", (event) => {
      event.stopImmediatePropagation();
      event.stopPropagation();
      event.preventDefault();
      //                   console.log("clickHistory", event);

      ExpressionSearchCommon.notifyBackground({ command: "insertSearchvalue", searchValue: event.target.value });
      //       ExpressionSearchChrome.dlgNode.close();
      ExpressionSearchChrome.dlgNode.comingFromHistory = true;
      //        setTimeout(event.target.parentElement.lastFocusedElement.focus, 100);;
      setTimeout(aNode.focus, 300);;
      ExpressionSearchChrome.dlgNode.removeAttribute("open");

    });
    /*
        select.addEventListener("change", (event) => {
          event.stopImmediatePropagation();
          event.stopPropagation();
          event.preventDefault();
  //               console.log("change", event);
          ExpressionSearchCommon.notifyBackground({ command: "insertSearchvalue", searchValue: event.target.options[event.target.options.selectedIndex].value });
          //       ExpressionSearchChrome.dlgNode.close();
          ExpressionSearchChrome.dlgNode.comingFromHistory = true;
    //        setTimeout(event.target.parentElement.lastFocusedElement.focus, 100);;
    setTimeout(aNode.focus, 300);;
    ExpressionSearchChrome.dlgNode.removeAttribute("open");
      });
      */
    /*
        dlgNode.addEventListener("mousedown", (event) => {
          //    event.preventDefault();
          //    event.stopImmediatePropagation();
          //  event.stopPropagation();
        });
    
    */
    /*
  dlgNode.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
          if (true) //(event.code == "Enter") 
          {
  //            console.log("click", event);
         //     event.target.options.selectedIndex, event, event.target.options[event.target.options.selectedIndex].value);
            ExpressionSearchCommon.notifyBackground({ command: "insertSearchvalue", searchValue: event.target.value });
            //       ExpressionSearchChrome.dlgNode.close();
            ExpressionSearchChrome.dlgNode.comingFromHistory = true;
            setTimeout(aNode.focus, 100);;
            ExpressionSearchChrome.dlgNode.removeAttribute("open");
          };
   
        },true);
   
  */
    let par = docP.createElement("div");
    par.textContent = "Search History";
    //     par.style.top = "10px";
    //Ctrl+right arrow to choose, Enter to select, left arrow to return to Search Input
    dlgNode.appendChild(par);
    //   option.text = "1";
    //   option.value = "1";
    //    select.add(option);
    let option = docP.createElement("option");
    option.text = "3";
    option.value = "3";
    select.add(option);
    select.size = 2;
    dlgNode.appendChild(select);
    select.style.fontSize = "11px";// dlgNode.style.left = "-600px";//box.left.toString() + "px";//"185px";//aNode.style.bottom;//clientHeight + aNode.clientTop;//"400px";

    ExpressionSearchChrome.dlgNode = dlgNode;


    /*
     let select = docP.createElement("select");
     select.id = "shadowSelect";
     let option = docP.createElement("option");
     option.textContent = "1";
     select.appendChild(option);
     option = docP.createElement("option");
     option.textContent = "2";
     select.appendChild(option);
     select.size = 2;
     */
    //   dlgNode.appendChild(select);


    //    dlgNode.show();
    //    aNode._inheritedElements.input.id = "esaut";
    //    aNode._inheritedElements.input.autocomplete = "on";
    //  aNode._inheritedElements.input.setAttribute("autocomplete", "on");
    //     console.log("pos", aNode, aNode._inheritedElements.input);
    box = aNode.getBoundingClientRect();
    //      console.log("pos", box);
    box = dlgNode.getBoundingClientRect();
    //      console.log("dlgNode", box);
    box = secRow.getBoundingClientRect();
    //      console.log("secRow", box);
    //    dlgNode.x = 0;
    //dlgNode.style= "margin-left:0px;"
    //  oldTextbox.parentNode.insertBefore(dlgNode, oldTextbox.nextSibling);
    //oldTextbox.insertAdjacentHTML("afterend", dlgNode);
    // dlgNode.show();
    //    dlgNode.focus();
    //aNode.addEventListener("focus", ()=>{dlgNode.show();}, false);
    //   aNode.addEventListener("blur", () => { dlgNode.close(); }, false);
    /*  aNode.addEventListener("focus", () => {
        win.parent.setTimeout(() => {
  //          console.log("focus", dlgNode);
   
          dlgNode.setAttribute("open", "");
          dlgNode.focus();
          let sel= docP.getElementById("shadowSelect");
          sel.selectedIndex = 1;
          sel.focus();
  //          console.log("focus2", dlgNode,sel);
        }, 300);
      }, false);
   
      */
    /*
            dlgNode.onblur = (event) => {
              //      event.preventDefault();
              //    event.stopImmediatePropagation();
      
  //              console.log("dialog event", event);
              ExpressionSearchChrome.dlgNode.removeAttribute("open");
              //  dlgNode.focus();
              //   win.setTimeout(() => { dlgNode.setAttribute("open", "");; }, 300)
            };
    */
    /*
          dlgNode.onclose = (event) => {
            //      event.preventDefault();
            //    event.stopImmediatePropagation();
    
  //            console.log("dialog event", event);
            //  dlgNode.focus();
            //   win.setTimeout(() => { dlgNode.setAttribute("open", "");; }, 300)
          };
          */
    /*
        dlgNode.addEventListener("click", (event) => {
          event.preventDefault();
                event.stopImmediatePropagation();
    
  //          console.log("dialog event");
        //  dlgNode.focus();
       //   win.setTimeout(() => { dlgNode.setAttribute("open", "");; }, 300)
       }, false);
       */
    if (typeof (win._expression_search) != 'undefined') {
      //102      return ExpressionSearchLog.log("expression search already loaded, return");
      win._expression_search.createdElements.push(aNode);
      win._expression_search.createdElements.push(dlgNode);      //115!!
    }
    //   console.log("created nodes",win._expression_search.createdElements);

    aNode.addEventListener("keypress", this.onSearchKeyPress, true); // false will be after onComand, too late
    //aNode.addEventListener("keypress", this.onSearchKeyPress, false); // false will be after onComand, too late
    //aNode.addEventListener("input", this.onSearchKeyPress, true); // false will be after onComand, too late
    //aNode.addEventListener("input", this.onTokenChange, true); // input can't get arrow key change but can get update when click2search
    aNode.addEventListener("click", this.onTokenChange, true); // to track selectEnd change
    aNode.addEventListener("blur", this.onSearchBarBlur, true);
    aNode.addEventListener("focus", this.onSearchBarFocus, true);
    //    aNode.addEventListener("submit", ev => ev.stopImmediatePropagation(), true);//submit in search-bar cancels input

    // Since we depend on the origibnal field, this is not needed.
    /*
    function handler(aEvent) {
      let filterValues = QuickFilterBarMuxer.activeFilterer.filterValues;
      let preValue =
        latchedFilterDef.name in filterValues
          ? filterValues[latchedFilterDef.name]
          : null;
      let [postValue, update] = latchedFilterDef.onCommand(
        preValue,
        domNode,
        aEvent,
        document
      );
      QuickFilterBarMuxer.activeFilterer.setFilterValue(
        latchedFilterDef.name,
        postValue,
        !update
      );
      if (update) {
        QuickFilterBarMuxer.deferredUpdateSearch();
      }
    };
    aNode.addEventListener("command", handler);
    */

    this.setSearchTimeout(win);
  },

  setSearchTimeout: function (win) {
    let doc = win.document;
    let aNode = doc.getElementById(this.textBoxDomId);
    if (!aNode) return;
    aNode.timeout = this.options.search_timeout || 1000000000;
  },

  back2OriginalFolder: function (win) {
    try {
      if (typeof (mail3pane._expression_search.originalURI) == 'undefined') return;
      mail3Pane.displayFolder(mail3pane._expression_search.originalURI); //can be  uri or folder
      //was       win.SelectFolder(mail3pane._expression_search.originalURI);
      //115  window.SelectFolder  exists but has no code in core  
    } catch (err) {
    }
  },

  // not works well for complex searchTerms. But it's for all folders.
  createQuickFolder: function (win, searchTerms, wnd3pn) {
    let mail3pane = win.gTabmail.currentAbout3Pane;  //points to an unfinished about3pane?
    //test


    //    console.log("createQuickfolder", win, mail3pane, wnd3pn);
    mail3pane = wnd3pn;    //115  let gFolderDisplay = win.gFolderDisplay;
    let currFolder = mail3pane.gFolder; //102 gFolderDisplay.displayedFolder;
    //102    win._expression_search.originalURI = currFolder.URI;
    mail3pane._expression_search.originalURI = currFolder.URI;
    let rootFolder = currFolder.rootFolder; // nsIMsgFolder
    let QSFolderName = "ExpressionSearch";
    let searchFolders = [];
    if (!rootFolder) {
      alert('Expression Search: Cannot determine root folder of search');
      return;
    }

    let virtual_folder_path = {};
    try {
      virtual_folder_path = JSON.parse(this.prefs.getStringPref('virtual_folder_path'))
    } catch (ex) {
      // Migrate old values?
    }

    // Get an nsIMsgFolder from the saved WebExtension MailFolder or fall back to the rootfolder
    let targetFolderParent = (virtual_folder_path.accountId)
      ? extension.folderManager.get(virtual_folder_path.accountId, virtual_folder_path.path)
      : rootFolder;

    if (!targetFolderParent) {
      alert('Expression Search: Cannot determine virtual folder path:' + virtual_folder_path);
      return;
    }

    let QSFolderURI = targetFolderParent.URI + "/" + QSFolderName;
    // If there is no ExpressionSearch virtual folder, or if we do not need to honour its searchFolder setting,
    // build a new list of folders to search.
    if (!targetFolderParent.containsChildNamed(QSFolderName) || !this.options.reuse_existing_folder) {
      for (let folder of rootFolder.descendants) {
        // only add non-virtual non-news folders
        if (!folder.isSpecialFolder(Ci.nsMsgFolderFlags.Newsgroup, false) && !folder.isSpecialFolder(Ci.nsMsgFolderFlags.Virtual, false)) {
          searchFolders.push(folder.URI);
        }
      }
    }

    // Check if folder exists already.
    if (targetFolderParent.containsChildNamed(QSFolderName)) {
      // modify existing folder
      let msgFolder = MailUtils.getExistingFolder(QSFolderURI);
      if (!msgFolder.isSpecialFolder(Ci.nsMsgFolderFlags.Virtual, false)) {
        alert('Expression Search: Non search folder ' + QSFolderName + ' is in the way');
        return;
      }
      // Prepare the virtual folder for searching.
      let virtualFolderWrapper = VirtualFolderHelper.wrapVirtualFolder(msgFolder);
      virtualFolderWrapper.searchTerms = searchTerms;
      // If reuse_existing_folder is TRUE, do not change its searchFolder setting.
      if (!this.options.reuse_existing_folder) {
        virtualFolderWrapper.searchFolders = searchFolders.join("|");
      }
      virtualFolderWrapper.onlineSearch = false;
      virtualFolderWrapper.cleanUpMessageDatabase();
      MailServices.accounts.saveVirtualFolders();
    } else {
      let tmphelp = VirtualFolderHelper.createNewVirtualFolder(QSFolderName, targetFolderParent, searchFolders.join("|"), searchTerms, false);
      //      console.log("virtf", tmphelp, tmphelp.virtualFolder);
    }

    if (this.options.load_virtual_folder_in_tab) {
      // Select folders to clear the search box.
      //win.SelectFolder
      mail3pane.displayFolder(QSFolderURI);
      //win.SelectFolder
      mail3pane.displayFolder(mail3pane._expression_search.originalURI);
      // Do not load the virtual folder directly, as that causes errors, first
      // open the root folder and then return to the virtual folder.
      win.document.getElementById("tabmail").openTab("folder", {
        folder: rootFolder,
      });
    } else {
      if (mail3pane._expression_search.originalURI == QSFolderURI) {
        // Select another folder to force reload of our virtual folder.
        //win.SelectFolder
        mail3pane.displayFolder(rootFolder.getFolderWithFlags(Ci.nsMsgFolderFlags.Inbox).URI);
      }
    }
    mail3pane.displayFolder(QSFolderURI)
    //TB102   win.SelectFolder(QSFolderURI);
  },

  //115  dbViewWrapperListener.threadPaneCommandUpdater.updateNextMessageAfterDelete(); 


  // select first message, expand first container if closed (still in 115??)
  selectFirstMessage: function (win, needSelect) { // needSelect: false:no foucus change, undefined:focus pan, true: focus to pan and select message
    if (!win || !win.document) return;
    //    console.log("viewwrpper", win, win.gViewWrapper);
    //  let doc = win.document;
    //  let aNode = doc.getElementById(this.textBoxDomId);
    //  let gFolderDisplay = win.gFolderDisplay;
    // if (!aNode || !gFolderDisplay) return;
    if (win.threadTree && win.threadTree._view) {
      let treeView = win.threadTree._view;// gFolderDisplay.tree.view; //nsITreeView
      //let dbViewWrapper = gFolderDisplay.view; // DBViewWrapper
      if (treeView && treeView.rowCount > 0) {  //&& dbViewWrapper 
        if (treeView.isContainer(0) && !treeView.isContainerOpen(0))
          treeView.toggleOpenState(0);
        if (typeof (needSelect) == 'undefined' || needSelect) {
          // focusing does not actually select the row...
          win.threadTree.table.body.focus();  //was threadPane.focus();
          if (needSelect) {
            let row = 0;
            // ...so explicitly select the currentIndex if available or the 1st one
            if (win.threadTree.currentIndex > -1) row = win.threadTree.currentIndex;//threadPane.view.selection.select(threadPane.currentIndex);
            else row = treeView.isContainer(0) && win.gViewWrapper.showGroupedBySort ? 1 : 0;





            win.threadTree.selectedIndex = row;  //treeView.selection.select(row);
            win.threadTree.scrollToIndex(row, true);  //gFolderDisplay.tree.ensureRowIsVisible(row);
          } // needSelect
        } // undefined or needSelect
      } // rowCount > 0
    }
    this.isEnter = false;
  },

  // select next/previous message, expand first container if closed
  selectNextOrPreviousMessage: function (win, upDown, needSelect) { // needSelect: false:no foucus change, undefined:focus pan, true: focus to pan and select message
    if (!win || !win.document) return;
    //    let doc = win.document;
    //    let aNode = doc.getElementById(this.textBoxDomId);
    //    let gFolderDisplay = win.gFolderDisplay;
    //    if (!aNode || !gFolderDisplay) return;
    if (win.threadTree && win.threadTree._view) {
      let treeView = win.threadTree._view;  //gFolderDisplay.tree.view; //nsITreeView
      //      let dbViewWrapper = gFolderDisplay.view; // DBViewWrapper
      if (treeView && treeView.rowCount > 0)  //115   && dbViewWrapper 
      {
        if (treeView.isContainer(0) && !treeView.isContainerOpen(0))
          treeView.toggleOpenState(0);
        if (typeof (needSelect) == 'undefined' || needSelect) {
          //          let threadPane = doc.getElementById("threadTree");
          // focusing does not actually select the row...
          win.threadTree.table.body.focus();  //was threadPane.focus();
          if (needSelect) {
            // ...so explicitly select the currentIndex if available or the 1st one
            //threadPane.view.selection.select(threadPane.currentIndex);
            var row = treeView.isContainer(0) && win.gViewWrapper.showGroupedBySort ? 1 : 0;
            if (win.threadTree.selectedIndex > -1) row = win.threadTree.selectedIndex;  //treeView.selection.currentIndex;//currentSelection;
            //row  = win.messenger.navigatePos;
            //          console.log("row", win.messenger.navigatePos, treeView.selection.currentIndex, treeView.selection, treeView);
            // gFolderDisplay.navigate(Ci.nsMsgNavigationType.forward, true);
            row += upDown;
            if (row < 0) row = 0;
            if (row > treeView.rowCount - 1) row = 0;
            win.threadTree.selectedIndex = row; //treeView.selection.select(row);
            win.threadTree.scrollToIndex(row);  //gFolderDisplay.tree.ensureRowIsVisible(row);
          } // needSelect
        } // undefined or needSelect
      } // rowCount > 0
    }
    this.isEnter = false;
  },

  calculateResult: function (e) {
    if (e.kind == 'op') {
      if (e.tok == '+' || (e.right != undefined && e.tok == '-') || e.tok == '*' || e.tok == '/') {
        var r1 = this.calculateResult(e.left);
        var r2 = this.calculateResult(e.right);
        if (r1.kind == 'error')
          return r1;
        else if (r2.kind == 'error')
          return r2;
        else {
          if (e.tok == '+')
            return { kind: 'num', tok: r1.tok + r2.tok };
          else if (e.tok == '-')
            return { kind: 'num', tok: r1.tok - r2.tok };
          else if (e.tok == '*')
            return { kind: 'num', tok: r1.tok * r2.tok };
          else if (e.tok == '/') {
            // divide by zero is okay, it just results in infinity
            return { kind: 'num', tok: r1.tok / r2.tok };
          }
        }
      } else if (e.tok == '-') {
        var r1 = calculateResult(e.left);
        if (r1.kind == 'error')
          return r1;
        else
          return { kind: 'num', tok: -r1.tok };
      }
    } else if (e.kind == 'num') {
      return e;
    }
    ExpressionSearchLog.log('Expression Search: unexpected expression tree when calculating result', 1);
    return { kind: 'error', tok: 'internal' };
  },

  showCalculationResult: function (win, expression) {
    let aNode = win.document.getElementById(this.textBoxDomId);
    if (!aNode) return;
    expression = expression.left; // skip the calc: specifier
    // compute the result of this calculation
    var r = this.calculateResult(expression);
    // print the expression,
    var lhs = ExpressionSearchExprToStringInfix(expression);
    var rhs = '' + ((r.kind == 'num') ? r.tok : "<<ERROR: " + r.tok + ">>");
    aNode.value = lhs + " = " + rhs;
    aNode.setSelectionRange(lhs.length, lhs.length + rhs.length + 3); // TODO: not work?
  },

  //Check conditions for search: corresponding modifier is hold on or middle button is pressed
  CheckClickSearchEvent: function (event) {
    // event.button: 0:left, 1:middle, 2:right
    if (event.button != 2) return false;
    if (ExpressionSearchChrome.options.c2s_enableCtrl && event.ctrlKey) return true;
    if (ExpressionSearchChrome.options.c2s_enableShift && event.shiftKey) return true;
    return false;
  },

  //Replace string using user-defined regexp. If not match, return original strings. 
  //If multiple matches, return all replaces, concatinated with OR operator
  RegexpReplaceString: function (str) {
    if (ExpressionSearchChrome.options.c2s_regexpMatch.length == 0) return str;
    try {
      let regexp = new RegExp(ExpressionSearchChrome.options.c2s_regexpMatch, "gi"); // with g modifier, r_match[0] is the first match intead of whole match string
      let r_match = str.match(regexp);
      if (!r_match) return str;
      let res = r_match.map(function (match) {
        return match.replace(regexp, ExpressionSearchChrome.options.c2s_regexpReplace);
      });
      let out = res.join(" or ");
      if (res.length > 1)
        out = "(" + out + ")";
      return out;
    } catch (err) {
      ExpressionSearchLog.log("Expression Search Caught Exception " + err.name + ":" + err.message + " with regex '" + ExpressionSearchChrome.options.c2s_regexpMatch + "'", 1);
      return str;
    }
  },

  onContextMenu: function (event) {
    //    debugger;
    let me = ExpressionSearchChrome;
    if ((me.options.c2s_enableCtrlReplace && event.ctrlKey) || (me.options.c2s_enableShiftReplace && event.shiftKey)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      //      console.log("click2search");
    };//our click to search

    if (!me) me = this;
    //     console.log("onContextMenu",me, ExpressionSearchChrome);
    let target = event.composedTarget;
    if (!target) return;
    let box = target.parentNode;
    if (!box) return;
    //    let win = ExpressionSearchChrome.getWinFromEvent(event);
    let win = me.getWinFromEvent(event);
    //        console.log("win cont", event, event.originalTarget.className, win, win.threadTree, win.threadTree._selection, win.threadTree.selectedIndex);
    let aNode = win.document.getElementById(ExpressionSearchChrome.textBoxDomId);
    let realWin = event.originalTarget.documentGlobal ? event.originalTarget.documentGlobal :
      event.originalTarget.ownerGlobal;
    if (!aNode || !realWin.gDBView) return; //beta??   //115?  || !win.gFolderDisplay)
    if (!me.CheckClickSearchEvent(event)) return;
    //    let cell = box.getCellAt(event.clientX, event.clientY); // row => 1755, col => { id : 'sizeCol', columns : array }
    // let sCellText1 =  event.originalTarget.parentNode.getAttribute("data-l10n-args");//box.title;
    //  console.log("click0",sCellText1);
    let sCellText = target.title; //sCellText1.title;  subjectCol
    //            let treeCell = win.threadTree.getCellAt(event.clientX, event.clientY);
    //   let row0 = treeCell.row;

    let row = win.threadTree.selectedIndex; //cell.row;
    let col = event.originalTarget.className;//cell.col;
    //        console.log("click", sCellText, row, col, win.threadTree, realWin);
    let token = "";
    let msgHdr = realWin.gDBView.getMsgHdrAt(row); //was: win
    switch (col) { //col.id) {
      case "thread-container":  //102"subjectCol":   
        sCellText = box.title;
        if ((me.options.c2s_enableCtrlReplace && event.ctrlKey) || (me.options.c2s_enableShiftReplace && event.shiftKey)) {
          sCellText = me.RegexpReplaceString(sCellText);
        }
        token = "simple";
        if (sCellText.indexOf("(") == 0)
          token = "s";
        let oldValue = "";
        while (oldValue != sCellText) {
          oldValue = sCellText;
          // \uFF1A is Chinese colon
          [/^\s*\S{2,3}(?::|\uFF1A)\s*(.*)$/, /^\s*\[.+\]:*\s*(.*)$/, /^\s+(.*)$/].forEach(function (element, index, array) {
            let newTxt = sCellText.replace(element, '$1');
            if (newTxt != '') sCellText = newTxt;
          });
        }
        break;
      case "sendercol-column": //102"senderCol":
        token = "f";
      //no break;
      case "recipientcol-column":  //102"recipientCol":
        if (token == "") token = "t";
      //no break;
      case "sio_inoutaddressCol": //showInOut support
      case "correspondentcol-column": //102"correspondentCol": https://bugzilla.mozilla.org/show_bug.cgi?id=36489
        if (token == "") { // not recipientCol
          let properties = event.originalTarget.parentElement.dataset.properties;
          //        console.log("properties", properties);
          //102box.view.getCellProperties(row, col).split(/ +/); // ['incoming', 'imap', 'read', 'replied', 'offline']
          token = (properties.indexOf("outgoing") >= 0 || properties.indexOf("incoming") >= 0) ? "t" : "f";
          //102          token = (properties.indexOf("in") >= 0  ? "t" : "f";
        }
        // parseMailAddresses needed undecoded option, so can't use mime2DecodedAuthor & mime2DecodedRecipients
        let addressesFromHdr = GlodaUtils.parseMailAddresses(token == 'f' ? msgHdr.author : msgHdr.recipients);
        // sCellText is already decoded, so can't use parseMailAddresses
        let addressesFromCell = MailServices.headerParser.parseDecodedHeader(sCellText);
        sCellText = addressesFromHdr.addresses.map(function (address, index) {
          let ret = address;
          let display = addressesFromCell[index].name;
          if (addressesFromHdr.fullAddresses[index] && display) {
            display = display.replace(/['"<>]/g, '');
            if (addressesFromHdr.fullAddresses[index].toLowerCase().indexOf(display.toLowerCase()) != -1)
              ret = display; // if display name is part of full address, then use display name
          }
          if (!me.options.c2s_removeDomainName) return ret;
          return ret.replace(/(.*)@.*/, '$1'); // use mail ID only if it's an email address and c2s_removeDomainName.
        }).join(' and ');
        if (addressesFromHdr.count > 1) sCellText = "(" + sCellText + ")";
        break;
      case "tagscol-column":
        token = "tag";
        sCellText = sCellText.replace(/\s+/g, ' and '); //maybe not correct for "To Do"
        sCellText = "(" + sCellText + ")";
        break;
      case "datecol-column":
        token = "date";
        // 5/20/2019, 6:00 PM => 5/20/2019
        // 6:00 PM => 6:00
        sCellText = sCellText.replace(/[,\s]+.*/g, '');
        break;
      default:
        return;
    }
    if (sCellText == "") return;
    win.quickFilterBar._showFilterBar(true); //115!!
    //102   win.QuickFilterBarMuxer._showFilterBar(true); //115!!
    //aNode.value = token + ":" + sCellText;
    aNode.overrideSearchTerm(token + ":" + sCellText);

    aNode.selectionEnd = aNode.selectionStart = 1;
    me.onTokenChange.apply(aNode, [event]);
    me.isEnter = true; // So the email can be selected
    // Stop event bubbling
    event.preventDefault();
    event.stopPropagation();
    //    aNode._fireCommand(aNode);  did start the search earlier? nowdone every 300ms automatically
    return;
  }.bind(ExpressionSearchChrome),

  createKeyset: function (win, mail3pane) {
    let doc = mail3pane.document;
    let mailKeys = doc.getElementById('mailKeys');
    if (!mailKeys) {
      console.error("no mailKeys");
      return;
    };
    let keyset = doc.createElementNS(XULNS, "keyset");
    keyset.id = 'expression-search-keyset';
    let key1 = doc.createElementNS(XULNS, "key");
    key1.setAttribute("key", extension.localeData.localizeMessage("focusSearch.key"));
    key1.setAttribute("modifiers", extension.localeData.localizeMessage("focusSearch.mod"));
    key1.setAttribute('oncommand', "ExpressionSearchChrome.setFocus(window)");
    let key2 = doc.createElementNS(XULNS, "key");
    key2.setAttribute("keycode", extension.localeData.localizeMessage("back2folder.keycode"));
    key2.setAttribute("modifiers", extension.localeData.localizeMessage("back2folder.mod"));
    key2.setAttribute('oncommand', "ExpressionSearchChrome.back2OriginalFolder(window)");
    keyset.insertBefore(key1, null);
    keyset.insertBefore(key2, null);
    mailKeys.insertBefore(keyset, null);
    win._expression_search.createdElements.push(keyset);
  },

  createTooltip: function (win, status_bar) {
    let doc = win.document;
    ExpressionSearchLog.info("tooltipdoc", doc);
    let tooltip = doc.createElementNS(XULNS, "tooltip");
    tooltip.id = tooltipId;
    tooltip.setAttribute('orient', 'vertical');
    tooltip.setAttribute('style', "white-space: pre-wrap; word-wrap:break-word; max-width: none; overflow: auto; ");
    let classes = ['token', 'info', 'match', 'term'];
    for (let i = 1; i <= 4; i++) {
      let description = doc.createElementNS(XULNS, "description");
      description.id = tooltipId + "-line" + i;
      description.setAttribute('class', 'tooltip-' + classes[i - 1]);
      if (i == 1 || i == 2) {
        description.textContent = extension.localeData.localizeMessage("info.helpLine" + i);
      } else {
        description.textContent = ' ';
      }
      if (i == 2) {
        let hbox = doc.createElementNS(XULNS, "hbox");
        let label = doc.createElementNS(XULNS, "label");
        label.value = "    ";
        description.addEventListener('click', function () { ExpressionSearchCommon.showHelpFile('expressionsearch.helpfile'); });
        hbox.insertBefore(label, null);
        hbox.insertBefore(description, null);
        tooltip.insertBefore(hbox, null);
      } else {
        tooltip.insertBefore(description, null);
      }
    }
    status_bar.insertBefore(tooltip, null);
    win._expression_search.createdElements.push(tooltip);

    // Fix tooltip background color issue on Ubuntu
    if (tooltip && tooltip.classList) {
      let color = win.getComputedStyle(tooltip, null).getPropertyValue("background-color"); // string: rgb(255, 255, 225)
      if (color == 'transparent') tooltip.classList.add("forceInfo");
    }
  },

  initStatusBar: function (win) {
    let win1 = Services.wm.getMostRecentWindow("mail:3pane");
    let doc = win1.document;
    let status_bar = doc.getElementById('status-bar');
    //   console.log("statusbar", status_bar, win, win1);
    //debugger;
    if (status_bar) { // add status bar icon
      this.createTooltip(win, status_bar);
      this.createKeyset(win, win1);
      this.createPopup(win, win1); // simple menu popup may can be in statusbarpanel by set that to 'statusbarpanel-menu-iconic', but better not
      let statusbarPanel;
      statusbarPanel = doc.createElementNS(XULNS, "hbox");
      statusbarPanel.classList.add('statusbarpanel');
      let statusbarIcon = doc.createElementNS(XULNS, "image");
      statusbarIcon.id = statusbarIconID;
      statusbarIcon.setAttribute('src', statusbarIconSrc);
      statusbarIcon.setAttribute('tooltip', tooltipId);
      statusbarIcon.setAttribute('popup', contextMenuID);
      statusbarIcon.setAttribute('context', contextMenuID);
      statusbarPanel.insertBefore(statusbarIcon, null);
      status_bar.insertBefore(statusbarPanel, null);
      win._expression_search.createdElements.push(statusbarPanel);
    }
  },

  addExpressionSearchFilter: function () {  //TB128/140: no longer in use
    //the filters are global, not in about:3pane

    //  if (!ExpressionSearchChrome.filterAdded) {
    //!!!!!
    let { ExpressionSearchFilter } = ChromeUtils.importESModule(
      "resource://expressionsearch/modules/ExpressionSearchFilter.sys.mjs" + query
    );
    QuickFilterManager.defineFilter(ExpressionSearchFilter);
    QuickFilterManager.textBoxDomId = ExpressionSearchFilter.domId;
    //ExpressionSearchChrome.filterAdded = true;
    //  };

  },

  addFilter: function (win) {
    if (!ExpressionSearchChrome.filterAdded) {
      //!!!!!
      let { ExpressionSearchFilter } = ChromeUtils.importESModule(
        "resource://expressionsearch/modules/ExpressionSearchFilter.sys.mjs" + query
      );
      QuickFilterManager.defineFilter(ExpressionSearchFilter);
      QuickFilterManager.textBoxDomId = ExpressionSearchFilter.domId;
      ExpressionSearchChrome.filterAdded = true;
      win.quickFilterBar._bindUI();
      ExpressionSearchLog.info("filter registered and connected to the quick filter bar"); // 2026-12-29



    };
  },
  // 2026-12-29 - the fault this guards against was silent: typing a search simply did nothing
  checkConnected: function (win) {
    try {
      if (!win || win.closed || !win.document || typeof (win._expression_search) == 'undefined') return; // also: unloaded meanwhile
      let box = win.document.getElementById(ExpressionSearchChrome.textBoxDomId);
      let def = QuickFilterManager.filterDefsByName ? QuickFilterManager.filterDefsByName["expression-search-filter"] : undefined;
      if (box && (def || !QuickFilterManager.filterDefsByName)) {
        ExpressionSearchLog.info("self-check passed: the search box is connected; it is in", box.ownerDocument == win.document ? "the mail pane" : "the main window");
        return;
      }
      console.error("Expression Search: the search box is not connected to the quick filter ("
        + (box ? "filter not registered" : "box not found from the mail pane") + "), so typing a search will do nothing. "
        + "Restart Thunderbird; if this message comes back, choose the quick filter bar as the box position in the add-on's options.");
    } catch (err) { }
  },

  reinstallFilters: async function (win) {
    // 2026-12-29 - these three were used below without being set ("tabWin is not defined")
    let tabWin = win.browsingContext.topChromeWindow;
    let mainWnd = tabWin;
    let tabmail = tabWin.document.getElementById("tabmail");
    tabWin.setTimeout(() => ExpressionSearchChrome.checkConnected(win), 5000);
    async function installFilterMut(records, observer) {
      for (const record of records) {
        for (const addedNode of record.addedNodes) {
          if (addedNode.id == "expression-search-textbox") { // 2026-12-29 - was "=", which renamed the node
            //            console.log("have Id in mut");
            try {
              observerMut.disconnect();
              await new Promise(resolve => mainWnd.setTimeout(resolve, 300));
              //          console.log("killed filters", QuickFilterManager);
              ExpressionSearchChrome.addFilter(win);
            }
            catch (ev) { };
            //      console.log("callback qfb-qs-textbox", addedNode, addedNode.parent);//, addedNode.ownerGlobal.gTabmail.currentAbout3Pane);
          }
        }
      }


    };

    if (!win.document.getElementById(ExpressionSearchChrome.textBoxDomId)) {
      var observerMut = new tabWin.MutationObserver(installFilterMut);
      observerMut.observe(tabmail, { subtree: true, childList: true });
      //      console.log("don't have Id", ExpressionSearchChrome.textBoxDomId);

    } else {
      //      console.log("have Id", ExpressionSearchChrome.textBoxDomId);
      ExpressionSearchChrome.addFilter(win);

    };

  },

  loadInto3pane: function (win) {
    ExpressionSearchLog.info("loadInto3pane");
    //   console.log("loadInto3pane", win, win.browsingContext.topChromeWindow);
    // let tabmail = win.browsingContext.topChromeWindow.document.getElementById("tabmail-tabbox");
    //    console.log("tabmail", tabmail);

    let me = ExpressionSearchChrome;

    let mainWnd = win.browsingContext.topChromeWindow;


    //kill filters

    /*  //still needed without monkeypatch??
    QuickFilterManager.killFilter("expression-search-filter");
    QuickFilterManager.killFilter("expression-search-unreplied");
    QuickFilterManager.textBoxDomId = ExpressionSearchChrome.originalFilterId;
    ExpressionSearchChrome.filterAdded = false;


    //end

*/

    //    let tabmail = mainWnd.document.getElementById("tabmail-tabbox");
    //         console.log("impl", mainWnd, tabmail, mainWnd.MutationObserver);
    //     let textbox = mainWnd.document.getElementById("qfb-qs-textbox");
    //     console.log("textbox", textbox);



    /* not used
        function ccal(records, observer) {
          for (const record of records) {
            for (const addedNode of record.addedNodes) {
              if (addedNode.id = "qfb-qs-textbox") {
                try {
                  //    QuickFilterManager.killFilter("expression-search-filter");
    
                }
                catch (ev) { };
                //      console.log("callback qfb-qs-textbox", addedNode, addedNode.parent);//, addedNode.ownerGlobal.gTabmail.currentAbout3Pane);
              }
            }
          }
    
    
        };
    */
    //  let observer1 = new mainWnd.MutationObserver(ccal);
    //  observer1.observe(tabmail, { subtree: true, childList: true });



    try {
      //TODO: What does this do? It messes up the unload and removes the filter bar from the UI, it is
      //      the only function which is using AOP. I looks like this is also handled by events and css.
      //me.initFunctionHook(win);
      //102
      //later      me.initStatusBar.apply(me, [win]);
      //      console.log("qfb", win.quickFilterBar, win.quickFilterBar._filterer);
      let tabWin = win.browsingContext.topChromeWindow;
      //     console.log("wins", win, tabWin);
      let tabmail = tabWin.document.getElementById("tabmail");
      //      win._expression_search.Monkeypatches["openTab"] = tabmail.openTab;
      //      tabmail.oldOpenTab = tabmail.openTab;
      async function openTabFkt(a, b) {
        //do this first
        if (a == "mail3PaneTab") {
          QuickFilterManager.killFilter("expression-search-filter");
          QuickFilterManager.killFilter("expression-search-unreplied");
          QuickFilterManager.textBoxDomId = ExpressionSearchChrome.originalFilterId;
          ExpressionSearchChrome.filterAdded = false;
        };
        //        console.log("opentb in tabfkt", a, b, this);
        let tabmail = this.browsingContext.topChromeWindow.document.getElementById("tabmail");
        if (a == "mail3PaneTab") {
          //          QuickFilterManager.killFilter("expression-search-filter");
          //          QuickFilterManager.killFilter("expression-search-unreplied");
          //          QuickFilterManager.textBoxDomId = ExpressionSearchChrome.originalFilterId;
          //          ExpressionSearchChrome.filterAdded = false;
          /* not needed?
                   async function vccal(records, observer) {
         //            console.log("mut", records, observer);
                     for (const record of records) {
                       for (const addedNode of record.addedNodes) {
                         if (addedNode.id = "expression-search-textbox") {
                           try {
                             //    QuickFilterManager.killFilter("expression-search-filter");
                             observerMut.disconnect();
                             await new Promise(resolve => mainWnd.setTimeout(resolve, 300));
                             //          console.log("killed filters", QuickFilterManager);
                             let newTab = tabmail.oldOpenTab(a, b);//oldOpenTab(a,b);
         //                    console.log("opentbmut", a, b, this, newTab);
         
                           }
                           catch (ev) { };
                           //      console.log("callback qfb-qs-textbox", addedNode, addedNode.parent);//, addedNode.ownerGlobal.gTabmail.currentAbout3Pane);
                         }
                       }
                     }
         
         
                   };
                   if (!this.document.getElementById(ExpressionSearchChrome.textBoxDomId)) {
                     var observerMut = new tabWin.MutationObserver(vccal);
                     observerMut.observe(tabmail, { subtree: true, childList: true });
         
                   } else {
         //            console.log("have Id, opentab");
                     let newTab = tabmail.oldOpenTab(a, b);//oldOpenTab(a,b);
         //            console.log("opentb", a, b, this, newTab);
         
                   };
         */
          //always because filter killed
          let newTab = tabmail.oldOpenTab(a, b);//oldOpenTab(a,b);

          //?         await new Promise(resolve => mainWnd.setTimeout(resolve, 1000));
          //          console.log("killed filters", QuickFilterManager);
          //??         let newTab = tabmail.oldOpenTab(a, b);//oldOpenTab(a,b);
          //??        console.log("opentb", a, b, this, newTab);
          //        console.log("tabmail", tabmail);
          //?          await new Promise(resolve => mainWnd.setTimeout(resolve, 1000));
          /*
          
                    //add domId into new tab, not yet enabling filter there as well
                    ExpressionSearchChrome.initSearchInput.apply(ExpressionSearchChrome, [newTab.chromeBrowser.contentWindow])
                    let exprBox = newTab.chromeBrowser.contentWindow.document.getElementById(ExpressionSearchChrome.textBoxDomId);
                    //          console.log("expBox", newTab, exprBox);
                    await new Promise(resolve => mainWnd.setTimeout(resolve, 300)); //sometimes, the node is not yet there
                    //     if (newTab.chromeBrowser.contentWindow == win) 
                    //          console.log("expBox1", newTab, exprBox);
                    for (let i = 0; i < 11; i++) {
                      exprBox = newTab.chromeBrowser.contentWindow.document.getElementById(ExpressionSearchChrome.textBoxDomId);
                      if (!exprBox) { await new Promise(resolve => mainWnd.setTimeout(resolve, 300)) }
                      else break; //sometimes, the node is not yet there
                      if (i > 0) console.log("finding node", i);
          
                    };
                    ExpressionSearchChrome.refreshFilterBar(newTab.chromeBrowser.contentWindow);
                    ExpressionSearchChrome.registerCallback(newTab.chromeBrowser.contentWindow);
          
                    ExpressionSearchChrome.addExpressionSearchFilter();
                    ExpressionSearchChrome.filterAdded = true;
                    exprBox = newTab.chromeBrowser.contentWindow.document.getElementById(ExpressionSearchChrome.textBoxDomId);
           */         //          console.log("expBox2", newTab, exprBox);
          return;
        }
        else {
          tabmail.oldOpenTab(a, b);
          return;
        }

      };
      //      let oldOpenTabbo = openTabFkt.bind(win);
      /*      */

      //     console.log("tabmail", tabmail);
      //      tabmail.openTab = oldOpenTabbo;//openTabFkt;
      /*
            var bindUI = win.quickFilterBar._bindUI;
            //      win._expression_search.Monkeypatches["MsgOpenNewTabForFolders"] = mainWnd.MsgOpenNewTabForFolders;
            //      mainWnd.MsgOpenNewTabForFoldersOriginalExprSearch = mainWnd.MsgOpenNewTabForFolders;
            var opnFkt = mainWnd.MsgOpenNewTabForFolders.bind(mainWnd);
            function test() {
      //               console.log("custombindUI");
              bindUI.call(win.quickFilterBar);
            };
      */
      /*  not used now?
           async function newMsgOpenNewTabForFolders(a, b) {
     //        console.log("MsgOpenNewTabForFolders", a, b);
             QuickFilterManager.killFilter("expression-search-filter");
             QuickFilterManager.killFilter("expression-search-unreplied");
             await new Promise(resolve => mainWnd.setTimeout(resolve, 300));
     
     
             opnFkt(a, b);//call(mainWnd,a,b);
             await new Promise(resolve => mainWnd.setTimeout(resolve, 1000));
             ExpressionSearchChrome.addExpressionSearchFilter();
           };
           */
      //     win.quickFilterBar._bindUI = test;
      //!!    mainWnd.MsgOpenNewTabForFolders = newMsgOpenNewTabForFolders;

      //    console.log("qfm", QuickFilterManager);

      //      var commctrlConvs = win.commandController._callbackCommands["cmd_openConversation"];
      //  win.commandController._callbackCommands.cmd_openConversationOriginalExprSearch =
      //    win.commandController._callbackCommands.cmd_openConversation;
      //     win._expression_search.Monkeypatches["cmd_openConversation"] = win.commandController._callbackCommands.cmd_openConversation;

      /*  not used now?
            var commctrlConvs = win.commandController._callbackCommands.cmd_openConversation;
           async function newConv() {
             //       console.log("cmd_openConversation()");
             QuickFilterManager.killFilter("expression-search-filter");
             QuickFilterManager.killFilter("expression-search-unreplied");
             await new Promise(resolve => mainWnd.setTimeout(resolve, 500));
     
     
             commctrlConvs();//call(mainWnd,a,b);
             await new Promise(resolve => mainWnd.setTimeout(resolve, 1000));
             ExpressionSearchChrome.addExpressionSearchFilter();
             //       console.log("after cmd_openConversation()");
           }
     */
      //     win.commandController._callbackCommands["cmd_openConversation"] = newConv;

      me.initStatusBar.apply(me, [win]);

      me.initSearchInput.apply(me, [win]);
      me.refreshFilterBar(win);
      me.registerCallback(win);

      /* 115!!
            let  getMsg = win.document.getElementById("button-getmsg");
            let  getMsgNew = getMsg.cloneNode(true);
            getMsgNew.label = "&getAllNewMsgCmd.label;";
            let getAll = getMsgNew.querySelector("#button-getAllNewMsg");
            let getAllNew = getAll.cloneNode();
      
            getMsgNew.id= getAllNew.id;
            getMsgNew.label = getAllNew.label;
            getMsgNew.tooltiptext=  "22";
  //          console.log("get", getMsg, getMsgNew);
            getAll.remove();    //  getMsg.
            getMsg.parentNode.replaceChild(getMsgNew, getMsg);
            //getAll.parentNode.replaceChild(getMsgNew, getAll);
      
            */
      //         console.log("win", win, win.document);
      let threadPane = win.document.getElementById("threadTree");
      //    console.log("threadtree", threadPane);
      if (threadPane) {
        // On Mac, contextmenu is fired before onclick, thus even break onclick  still has context menu
        threadPane.addEventListener("contextmenu", me.onContextMenu, true);
      };

      // This only needs to be done once after the first window is loaded, the_bindUI() call
      // also does not seem to be needed for every new window.

      ExpressionSearchChrome.reinstallFilters.apply(me, [win]);;
      /*   was, now waiting for id
            if (!ExpressionSearchChrome.filterAdded) {
              let { ExpressionSearchFilter } = ChromeUtils.import("resource://expressionsearch/modules/ExpressionSearchFilter.jsm");
              QuickFilterManager.defineFilter(ExpressionSearchFilter);
              QuickFilterManager.textBoxDomId = ExpressionSearchFilter.domId;
              ExpressionSearchChrome.filterAdded = true;
              //102        win.QuickFilterBarMuxer._bindUI();
      
              win.quickFilterBar._bindUI();
      
      
      
            };
      */
    } catch (ex) {
      ExpressionSearchLog.logException(ex);
    }

  },


  loadInto3paneTab: function (win) {
    ExpressionSearchLog.info("loadInto3paneTab");
    //      console.log("loadInto3paneTab", win, win.browsingContext.topChromeWindow);
    // let tabmail = win.browsingContext.topChromeWindow.document.getElementById("tabmail-tabbox");
    //    console.log("tabmail", tabmail);

    let me = ExpressionSearchChrome;

    let mainWnd = win.browsingContext.topChromeWindow;
    let tabmail = mainWnd.document.getElementById("tabmail-tabbox");
    //         console.log("impl", mainWnd, tabmail, mainWnd.MutationObserver);
    //     let textbox = mainWnd.document.getElementById("qfb-qs-textbox");
    //     console.log("textbox", textbox);





    try {
      //TODO: What does this do? It messes up the unload and removes the filter bar from the UI, it is
      //      the only function which is using AOP. I looks like this is also handled by events and css.
      //me.initFunctionHook(win);
      //102
      //already done   me.initStatusBar.apply(me, [win]);
      //      console.log("qfb", win.quickFilterBar, win.quickFilterBar._filterer);
      //var bindUI = win.quickFilterBar._bindUI;
      //function test() {
      //       console.log("custombindUI");
      //  bindUI.call(win.quickFilterBar);
      //};
      //     win.quickFilterBar._bindUI = test;

      //    console.log("qfm", QuickFilterManager);


      me.initSearchInput.apply(me, [win]);
      me.refreshFilterBar(win);
      me.registerCallback(win);

      /* 115!!
            let  getMsg = win.document.getElementById("button-getmsg");
            let  getMsgNew = getMsg.cloneNode(true);
            getMsgNew.label = "&getAllNewMsgCmd.label;";
            let getAll = getMsgNew.querySelector("#button-getAllNewMsg");
            let getAllNew = getAll.cloneNode();
      
            getMsgNew.id= getAllNew.id;
            getMsgNew.label = getAllNew.label;
            getMsgNew.tooltiptext=  "22";
  //          console.log("get", getMsg, getMsgNew);
            getAll.remove();    //  getMsg.
            getMsg.parentNode.replaceChild(getMsgNew, getMsg);
            //getAll.parentNode.replaceChild(getMsgNew, getAll);
      
            */
      //         console.log("win", win, win.document);
      let threadPane = win.document.getElementById("threadTree");
      //    console.log("threadtree", threadPane);
      if (threadPane) {
        // On Mac, contextmenu is fired before onclick, thus even break onclick  still has context menu
        threadPane.addEventListener("contextmenu", me.onContextMenu, true);
      };

      // This only needs to be done once after the first window is loaded, the_bindUI() call
      // also does not seem to be needed for every new window.
      ExpressionSearchChrome.reinstallFilters.apply(me, [win]);;
      /* was 
            if (!ExpressionSearchChrome.filterAdded) {
              let { ExpressionSearchFilter } = ChromeUtils.import("resource://expressionsearch/modules/ExpressionSearchFilter.jsm");
              QuickFilterManager.defineFilter(ExpressionSearchFilter);
              QuickFilterManager.textBoxDomId = ExpressionSearchFilter.domId;
              ExpressionSearchChrome.filterAdded = true;
      */
      //102        win.QuickFilterBarMuxer._bindUI();
      /*??
              waitForElement("#expression-search-textbox", win.document).then(
                elm2 => waitForElement("#exp-search-qfb-unreplied", win.document).then(elm => win.quickFilterBar._bindUI()));
      
      ??*/

      //?      }
      //?      else
      //win.quickFilterBar._bindUI();
      //        waitForElement("#expression-search-textbox", win.document).then(elm => win.quickFilterBar._bindUI());
      /*??        waitForElement("#expression-search-textbox", win.document).then(
                elm2 => waitForElement("#exp-search-qfb-unreplied", win.document).then(elm => win.quickFilterBar._bindUI()));
      ??*/
      ;
    } catch (ex) {
      ExpressionSearchLog.logException(ex);
    }

  },

  loadIntoVirtualFolderList(win) {
    let me = ExpressionSearchChrome;
    try {
      me.initFolderSelect(win);
      //TODO: What does this do? It messes up the unload and removes the filter bar from the UI, it is
      //      the only function which is using AOP. I looks like this is also handled by events and css.
      //me.initFunctionHook4VirtualFolder(win);
    } catch (ex) {
      ExpressionSearchLog.logException(ex);
    }
  },

  load_qfbPivot(win) {
    let me = ExpressionSearchChrome;
    try {
      me.initFolderSelect(win);
      //TODO: What does this do? It messes up the unload and removes the filter bar from the UI, it is
      //      the only function which is using AOP. I looks like this is also handled by events and css.
      //me.initFunctionHook4VirtualFolder(win);
    } catch (ex) {
      ExpressionSearchLog.logException(ex);
    }
  },


  Load: function (win) {
    //debugger;
    // 2026-12-29 - was setVerbose(false): every load switched the "verbose information" option off again
    ExpressionSearchLog.setVerbose(!!(ExpressionSearchChrome.options && ExpressionSearchChrome.options.enable_verbose_info));
    //   console.log("win", win, win.document, win.document.documentElement,win.document.documentElement.windowtype );
    //102   let type = win.document.documentElement.getAttribute('windowtype');
    let type = win.document.URL;
    if (!["about:3pane", "mail:3pane", "mailnews:virtualFolderList"].includes(type)) {
      console.error("Load: wrong window type", win);
      return;
    }
    if (typeof (win._expression_search) != 'undefined') {
      //102      return ExpressionSearchLog.log("expression search already loaded, return");
    }

    ExpressionSearchLog.info("Start Load() into new window");
    win.QuickFilterBarMuxer = win.QuickFilterBar;
    win._expression_search = {
      createdElements: [],
      hookedFunctions: [],
      Monkeypatches: [],

      savedPosition: 0,
      timer: Cc["@mozilla.org/timer;1"].createInstance(Ci.nsITimer),
      originalURI: undefined
    };

    //102    if (type == 'mail:3pane') {
    if (type == 'about:3pane') {
      ExpressionSearchChrome.loadInto3pane(win);
      //  ExpressionSearchChrome.load_qfbPivot(win);
    } else if (type == 'mailnews:virtualFolderList') {
      ExpressionSearchChrome.loadIntoVirtualFolderList(win);
    }
  },


  LoadTab: function (win) {
    // debugger;
    //  console.log("LoadTab");
    // 2026-12-29 - was setVerbose(false): every load switched the "verbose information" option off again
    ExpressionSearchLog.setVerbose(!!(ExpressionSearchChrome.options && ExpressionSearchChrome.options.enable_verbose_info));
    //   console.log("win", win, win.document, win.document.documentElement,win.document.documentElement.windowtype );
    //102   let type = win.document.documentElement.getAttribute('windowtype');
    let type = win.document.URL;
    if (!["about:3pane", "mail:3pane", "mailnews:virtualFolderList"].includes(type)) {
      console.error("Load: wrong window type", win);
      return;
    }
    if (typeof (win._expression_search) != 'undefined') {
      //102      return ExpressionSearchLog.log("expression search already loaded, return");
    } else {
      win._expression_search = {
        createdElements: [],
        hookedFunctions: [],
        savedPosition: 0,
        timer: Cc["@mozilla.org/timer;1"].createInstance(Ci.nsITimer),
        originalURI: undefined
      };

    };

    ExpressionSearchLog.info("Start LoadTab() into new tab");
    win.QuickFilterBarMuxer = win.QuickFilterBar;
    /*
        win._expression_search = {
          createdElements: [],
          hookedFunctions: [],
          savedPosition: 0,
          timer: Cc["@mozilla.org/timer;1"].createInstance(Ci.nsITimer),
          originalURI: undefined
        };
    */
    //102    if (type == 'mail:3pane') {
    if (type == 'about:3pane') {
      ExpressionSearchChrome.loadInto3paneTab(win);
      //  ExpressionSearchChrome.load_qfbPivot(win);
    } else if (type == 'mailnews:virtualFolderList') {
      ExpressionSearchChrome.loadIntoVirtualFolderList(win);
    }
  },
  setFocus: function (win) {
    if (ExpressionSearchChrome.options.move2bar == 0 && !QuickFilterBarMuxer.activeFilterer.visible)
      QuickFilterBarMuxer._showFilterBar(true);
    let aNode = win.document.getElementById(this.textBoxDomId);
    if (aNode) aNode.focus();
  },

  addMenuItem: function (menu, doc, parent) {
    let item = doc.createElementNS(XULNS, "menuitem");
    item.setAttribute('label', menu[0]);
    if (menu[1]) item.setAttribute('image', menu[1]);
    if (typeof (menu[2]) == 'function') item.addEventListener('command', menu[2], false);
    if (menu[3]) {
      for (let attr in menu[3]) {
        item.setAttribute(attr, menu[3][attr]);
      }
    }
    item.setAttribute('class', "menuitem-iconic");
    parent.insertBefore(item, null);
  },

  createPopup: function (aWindow, mail3pane) {
    let doc = mail3pane.document;
    let popupset = doc.createElementNS(XULNS, "popupset");
    popupset.id = popupsetID;
    let menupopup = doc.createElementNS(XULNS, "menupopup");
    menupopup.id = contextMenuID;
    //!!!!!
    let { ExpressionSearchCommon } = ChromeUtils.importESModule(
      "resource://expressionsearch/modules/ExpressionSearchCommon.sys.mjs" + query
    );

    [
      [extension.localeData.localizeMessage("dialog.settings"), "chrome://global/skin/icons/settings.svg", function () { ExpressionSearchCommon.openWindow('/html/esPrefDialog.html'); }],
      [extension.localeData.localizeMessage("option.help"), "resource://expressionsearch/skin/help.png", function () { ExpressionSearchCommon.showHelpFile('expressionsearch.helpfile'); }],
      [extension.localeData.localizeMessage("donate.label"), "resource://expressionsearch/" + extension.localeData.localizeMessage("donate.image"), function () { ExpressionSearchCommon.openLinkExternally("https://www.paypal.com/donate?hosted_button_id=EMVA9S5N54UEW"); }],
      ["Report Bug", "resource://expressionsearch/skin/information.png", function () { ExpressionSearchCommon.openLinkExternally("https://github.com/opto/expression-search-NG/issues"); }],
      [extension.localeData.localizeMessage("about.about"), "resource://expressionsearch/skin/statusbar_icon.png", function () { ExpressionSearchCommon.openWindow("/html/about.html", "", { type: "popup", width: 470, height: 310 }); }],
    ].forEach(function (menu) {
      ExpressionSearchChrome.addMenuItem(menu, doc, menupopup);
    });
    popupset.insertBefore(menupopup, null);
    doc.documentElement.insertBefore(popupset, null);
    aWindow._expression_search.createdElements.push(popupsetID);
  },

  // for VirtualFolder select dialog
  initFolderSelect: function (win) {
    let doc = win.document;
    let folderPickerTree = doc.getElementById('folderPickerTree');
    if (!folderPickerTree) {
      ExpressionSearchLog.log("Expression Search: Can't find folderPickerTree", "Error");
      return;
    }

    let selectall = doc.createElementNS(XULNS, "button");
    selectall.setAttribute("label", extension.localeData.localizeMessage("virtualfolder.selectall"));
    selectall.setAttribute('oncommand', "ExpressionSearchChrome.changeAllFolder(window, true);");

    let clearall = doc.createElementNS(XULNS, "button");
    clearall.setAttribute("label", extension.localeData.localizeMessage("virtualfolder.clearall"));
    clearall.setAttribute('oncommand', "ExpressionSearchChrome.changeAllFolder(window, false);");

    let mode = doc.createElementNS(XULNS, "label");
    mode.setAttribute("value", extension.localeData.localizeMessage('virtualfolder.modelabel'));

    let menulist = doc.createElementNS(XULNS, "menulist");
    menulist.id = 'esFolderType';

    let modesingle = doc.createElementNS(XULNS, "menuitem");
    modesingle.setAttribute("label", extension.localeData.localizeMessage("virtualfolder.modesingle"));
    modesingle.setAttribute("value", 0);

    let modechild = doc.createElementNS(XULNS, "menuitem");
    modechild.setAttribute("label", extension.localeData.localizeMessage("virtualfolder.modechild"));
    modechild.setAttribute("value", 1);

    let modedescendants = doc.createElementNS(XULNS, "menuitem");
    modedescendants.setAttribute("label", extension.localeData.localizeMessage("virtualfolder.modedescendants"));
    modedescendants.setAttribute("value", 2);

    let menupopup = doc.createElementNS(XULNS, "menupopup");
    menupopup.insertBefore(modesingle, null);
    menupopup.insertBefore(modechild, null);
    menupopup.insertBefore(modedescendants, null);
    menulist.insertBefore(menupopup, null);

    let hbox = doc.createElementNS(XULNS, "hbox");
    hbox.setAttribute("align", "center");
    hbox.insertBefore(selectall, null);
    hbox.insertBefore(clearall, null);
    hbox.insertBefore(mode, null);
    hbox.insertBefore(menulist, null);

    folderPickerTree.parentNode.insertBefore(hbox, folderPickerTree);
    win._expression_search.createdElements.push(hbox);
  },

  initFunctionHook4VirtualFolder: function (win) {
    if (typeof (win.gSelectVirtual) == 'undefined' || typeof (win.gFolderTreeView) == 'undefined') return;
    try {
      // How to deal with multi select and reverse?
      win._expression_search.hookedFunctions.push(ExpressionSearchAOP.around({ target: win.gSelectVirtual, method: '_toggle' }, function (invocation) {
        let result = invocation.proceed(); // change folder's state first
        let typeSel = win.document.getElementById('esFolderType');
        let aRow = invocation.arguments[0];
        let folder = win.gFolderTreeView._rowMap[aRow]._folder;
        if (!typeSel || typeSel.value == 0 || !folder) return result;
        ExpressionSearchChrome.changeSubFolder(win, typeSel.value, folder);
        win.gFolderTreeView._tree.invalidate();
        return result;
      })[0]);
    } catch (err) {
      ExpressionSearchLog.logException(err);
    }
  },

  changeSubFolder: function (win, type, folder) {
    try {
      for (let child of folder.subFolders) {
        ExpressionSearchChrome.setFolderSelected(win, child, folder);
        if (type == 2 && child.hasSubFolders && child.numSubFolders > 0) {
          ExpressionSearchChrome.changeSubFolder(win, type, child);
        }
      }
    } catch (err) {
      ExpressionSearchLog.logException(err);
    }
  },

  changeAllFolder: function (win, state) {
    try {
      let accounts = MailServices.accounts.accounts;
      for (let account of accounts) {
        ExpressionSearchChrome.setFolderSelected(win, account.incomingServer.rootFolder, 0, state);
        ExpressionSearchChrome.changeSubFolder(win, 2, account.incomingServer.rootFolder);
        win.gFolderTreeView._tree.invalidate();
      }
    } catch (err) {
      ExpressionSearchLog.logException(err);
    }
  },

  setFolderSelected: function (win, folder, refFolder, state) {
    if (typeof (state) == 'undefined') {
      state = refFolder.inVFEditSearchScope || win.gSelectVirtual._selectedList.has(refFolder);
    }
    if (folder.setInVFEditSearchScope) { // < TB59
      folder.setInVFEditSearchScope(state, false /* subscope, not implemented */);
    } else {
      let selectedList = win.gSelectVirtual._selectedList;
      let selected = selectedList.has(folder);
      if (selected != state) {
        if (selectedList.has(folder))
          selectedList.delete(folder);
        else
          selectedList.add(folder);
      }
    }
  }

};

