/*
 *
 * Code for TB 78 or later: Creative Commons (CC BY-ND 4.0):
 *      Attribution-NoDerivatives 4.0 International (CC BY-ND 4.0) 
 *
 * Copyright: Klaus Buecher/opto 2021
 * Contributors:  see Changes.txt
 */

// Note: This script is loaded as a ES6 module (see manifest.json) and can load
//       other modules and can use await in file scope code.

import {
  GetSearchStringArray,
  updateSearchStringArray,
  wait,
  translateURL,
  noPastSearches
} from "./scripts/tools.js";

//!!
var test = "test";
var donTimer;
var opWindow = null;
var XNotesInstalled = false, BookmarksInstalled = false;
//var noPastSearches = 12;  now in tools
var currentSelectedFolder = null;
//!!


messenger.runtime.onInstalled.addListener(async ({ reason, temporary }) => {
  // debugger;
  //  console.log("onInstalled");
  if (temporary) {
    // skip during development
    //   return; 
  };
  setTimeout(() => { let url = messenger.runtime.getURL("html/donations.html"); messenger.windows.create({ url: url, type: "popup" }); }, 5000);
  donTimer = setInterval(() => { let url = messenger.runtime.getURL("html/donations1.html"); messenger.windows.create({ url: url, type: "popup" }); }, 3 * 24 * 60 * 60 * 1000);

  switch (reason) {
    case "install":
      {
        let url = messenger.runtime.getURL("html/installed.html");
        //         url = messenger.runtime.getURL("html/index.html");
        await messenger.tabs.create({ url });
        await messenger.storage.local.set({ "lastSearchvalue": "" });
        await messenger.storage.local.set({ "pastSearches": "" });
        url = messenger.runtime.getURL("html/searchhistory.html");
        //        await messenger.windows.create({ url: url, type: "popup" });

      }
      break;

    case "update":
      {
        let url = messenger.runtime.getURL("html/update.html");
        //        url = messenger.runtime.getURL("html/index.html");
        await messenger.tabs.create({ url });
        let lastSearchvalue = await messenger.storage.local.get("lastSearchvalue");
        if (lastSearchvalue.lastSearchvalue == null) messenger.storage.local.set({ "lastSearchvalue": "" });
        url = messenger.runtime.getURL("html/searchhistory.html");
        //        await messenger.windows.create({ url: url, type: "popup" });
      }
      break;
  }
});

//!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
// The very first thing we have to do is to init() ExpressionSearch!
await messenger.ExpressionSearch.init();

messenger.NotifyTools.onNotifyBackground.addListener(async (info) => {

  switch (info.command) {
    case "insertSearchvalue":
      messenger.ExpressionSearch.setSearchValue(info.searchValue.toString());
      break;
    case "getSearchHistory":
      let searches = await messenger.storage.local.get("pastSearches");
      //     console.log("not", searches);

      return searches.pastSearches;
      break;
    case "lastSearchvalueForHistory":
      updateSearchStringArray(info.lastSearchvalue);
      break;
    case "lastSearchvalue":
      //           console.log("lastSearchvalue", info.lastSearchvalue);
      messenger.storage.local.set({ "lastSearchvalue": info.lastSearchvalue });
      //      updateSearchStringArray( info.lastSearchvalue);  //may be too many similiar values
      break;
    case "showPage":
      switch (info.type) {
        case "tab":
          info.createData.url = translateURL(info.url, info.anchor);
          browser.tabs.create(info.createData);
          break;
        case "window":
          info.createData.url = translateURL(info.url, info.anchor);
          browser.windows.create(info.createData);
          break;
        case "external":
          browser.windows.openDefaultBrowser(info.url);
          break;
      };
      break;


    case "getAllXNotes":
//      console.log("bgr all xn0", setTimeout);//!!
      let messageA = { command: "getAllXNotes" };
      let all = {};
      let respA;
      try {
        /* */
        respA = await browser.runtime.sendMessage(
          "xnote@froihofer.net",
          messageA
        );
      }
      catch (ev) {
        await new Promise(resolve => setTimeout(resolve, 400)); //may race at install

        respA = await browser.runtime.sendMessage(
          "xnote@froihofer.net",
          messageA
        );


      };
//      console.log("bgr all xn", respA);//!!
      /*
            for (let i = 0; i < respA.keys.length; i++) {
              let key = respA.keys[i];
              let elem = respA.elems[key];//await
              //         console.log("key", key, "elem", elem);
              //         console.log("elkey", elem[key]);
              all[key] = elem[key];
            };
      */
      return respA;

      //return all;

      break;


    case "getAllBookmarks":
      let messageB = { command: "getAllBookmarks" };
      /* */
      let respB = await browser.runtime.sendMessage(
        "bookmarks@opto.one",
        messageB
      );
      // console.log("bgr all bookm", respB)
      return respB;

      break;

    case "BookmarksInstalled":
      try { let BookmarksInstalled = await browser.management.get("bookmarks@opto.one"); }
      catch (e) { return false };

      return BookmarksInstalled.enabled;

      break;



    case "XNotesInstalled":
      try { XNotesInstalled = await browser.management.get("xnote@froihofer.net"); }     //{command: "getAllXNotes"};
      catch (e) { return false };
      // console.log("XNotesInstalled", XNotesInstalled); 
      return XNotesInstalled.enabled;

      break;

    case "xnote":
      // info.createData.url = translateURL(info.url, info.anchor);
      //   console.log("xnote", info.hdrID);
      let message = { command: "getXnote", hdrID: info.hdrID };
      /* */
      let resp = await browser.runtime.sendMessage(
        "xnote@froihofer.net",
        message
      );
      //       console.log("resp", resp.text);
      if (typeof (resp) != "undefined") console.log("resp", resp.text); else { resp = {}; resp.text = ""; };

      //      await messenger.NotifyTools.notifyExperiment({ command: "sendNote", hdrID: info.hdrID, note: resp.text });
      return resp.text;
    //        break;

    //      return;
  }
});

/*
//console.log("before onInstalled");
messenger.runtime.onInstalled.addListener(async ({ reason, temporary }) => {
//  debugger;
//  console.log("onInstalled");
  if (temporary) {
    // skip during development
    //   return; 
  };
  setTimeout(() => { let url = messenger.runtime.getURL("html/donations.html"); messenger.windows.create({ url: url, type: "popup" }); }, 5000);
  donTimer = setInterval(() => { let url = messenger.runtime.getURL("html/donations1.html"); messenger.windows.create({ url: url, type: "popup" }); }, 3 * 24 * 60 * 60 * 1000);

  switch (reason) {
    case "install":
      {
        let url = messenger.runtime.getURL("html/installed.html");
        //         url = messenger.runtime.getURL("html/index.html");
        await messenger.tabs.create({ url });
        await messenger.storage.local.set({ "lastSearchvalue": "" });
        await messenger.storage.local.set({ "pastSearches": "" });
        url = messenger.runtime.getURL("html/searchhistory.html");
        //        await messenger.windows.create({ url: url, type: "popup" });

      }
      break;

    case "update":
      {
        let url = messenger.runtime.getURL("html/update.html");
        //        url = messenger.runtime.getURL("html/index.html");
        await messenger.tabs.create({ url });
        let lastSearchvalue = await messenger.storage.local.get("lastSearchvalue");
        if (lastSearchvalue.lastSearchvalue == null) messenger.storage.local.set({ "lastSearchvalue": "" });
        url = messenger.runtime.getURL("html/searchhistory.html");
        //        await messenger.windows.create({ url: url, type: "popup" });
      }
      break;
  }
});
*/

browser.runtime.onMessage.addListener((request, sender, sendResponse) => {
  sendResponse({ response: "Response from background script" });
  //  console.log(`A content script sent a message: ${request.command}`);
  if (request.command == "stopDonPopup") clearInterval(donTimer);

  if (request.command == "opensearchInTab") {
    //   console.log("opensearch");
    if (currentSelectedFolder) messenger.ExpressionSearchTools.openSearchInTab(currentSelectedFolder.accountId, currentSelectedFolder.path);   // use first selected folder

  };
});

messenger.runtime.onMessageExternal.addListener(async (message, sender, sendResponse) => {
  if (sender.id === "xnote@froihofer.net") {

    if (message.command == "setXNoteInstalled") {
      //      console.log("hdr", message.hdrMsgId);
//          console.log("receiv load XN stor to ES");
      await messenger.ExpressionSearch.setXNoteInstalled(true);//creates xnote variable and does  fill it
      return "done";

    };
    if (message.command == "saveXnote") {
      //   console.log("hdr", message.hdrMsgId);
      messenger.ExpressionSearchTools.setXNote(message.hdrMsgId, message.note);
      return;

    };
    if (message.command == "deleteXnote") {
      //   console.log("hdr", message.hdrMsgId);
      messenger.ExpressionSearchTools.deleteXNote(message.hdrMsgId);
      return;

    };

    if (message.command == "searchXNotes") {
      //   console.log("hdr", message.hdrMsgId);
      //    console.log("exp search:  xnote search clicked");
      let currW = await browser.windows.getCurrent();
      opWindow = await browser.windows.create({
        url: "html/searchops.html", type: "popup", width: Math.round(0.95 * currW.width), height: Math.round(0.35 * currW.height),
        top: Math.round(currW.top + 0.5 * currW.height)
      });
      await new Promise(resolve => setTimeout(resolve, 300));
      messenger.runtime.sendMessage({
        command: "options-setXNote"
      });

      return;

    };


  };

});

browser.commands.onCommand.addListener(async function (command) {
  if (command === "search-query-builder") {
    let currW = await browser.windows.getCurrent();
    await browser.windows.create({
      url: "html/searchops.html", type: "popup", width: Math.round(0.95 * currW.width), height: Math.round(0.35 * currW.height),
      top: Math.round(currW.top + 0.5 * currW.height)
    });
  }
});

messenger.spaces.create("MoreSearch", "html/searchInTab.html");

messenger.browserAction.onClicked.addListener(async (tab, info) => {
  //   await browser.windows.create({ url: "popup/searchops.html", type:"popup", height: 700, width: 900 });
  //console.log("BA");
  //messenger.ExpressionSearch.setSearchValue("");
  /* */
  //  let prefersDarkMode = window.matchMedia("(prefers-color-scheme:dark)").matches;
  //  console.log("dark",prefersDarkMode );
  if (info.modifiers.includes("Shift")) {
    // console.log("Shift");
    let actTab = await messenger.mailTabs.getCurrent();
    let selFolders = await messenger.mailTabs.getSelectedFolders(actTab.id);
    if (selFolders.length)
      messenger.ExpressionSearchTools.openSearchInTab(selFolders[0].accountId, selFolders[0].path);   // use first selected folder
  } else {
    let currW = await browser.windows.getCurrent();
    // console.log("opW",opWindow);
    // let currT = await messenger.mailTabs.getCurrent();
    // let msg = await messenger.messageDisplay.getDisplayedMessage(currT.id);   //"messagesRead",
    // console.log("msg", msg);
    // msg = await messenger.mailTabs.getSelectedMessages(currT.id);
    // console.log("sel msgs", msg);

    //  let message = {command: "getXnote", hdrID: msg.headerMessageId};
    // let message = {command: ""};
    // let message = { command: "getAllXnotes" };

    //  let resp = await browser.runtime.sendMessage(
    //    "xnote@froihofer.net",
    //    message
    //  );
    // console.log("resp", resp);
    // messenger.ExpressionSearchTools.setXNote(msg.headerMessageId, Object.values( resp)[0]);
    /*  */
    /**/
    //show ops window
    try {
      await messenger.windows.update(opWindow.id, { focused: true });
    }
    catch (ee) {

      opWindow = await browser.windows.create({
        url: "html/searchops.html", type: "popup", width: Math.round(0.95 * currW.width), height: Math.round(0.35 * currW.height),
        top: Math.round(currW.top + 0.5 * currW.height)
      });
      //  console.log("opW",opWindow);
    }
  }

});

messenger.windows.onFocusChanged.addListener((id) => {
  //console.log("foc", id); 
  //  if (opWindow != null) messenger.windows.update(opWindow.id, { focused: true });
})

// This could be inlined now.
async function main() {
  //  console.log("main");
  await messenger.ExpressionSearch.initPrefs();
  await wait(1700);
  const windows = await messenger.windows.getAll();
  for (let window of windows) {
    // initWindow() knows if the window needs init.
    //   console.log("wnd name", window.type);
    await messenger.ExpressionSearch.initWindow(window.id);
    //    await messenger.ExpressionSearchTools.initWindow(window.id);
    let tabs = await messenger.tabs.query({ mailTab: true });
    for (let tab of tabs) {
      await messenger.ExpressionSearch.insertSearchbox(tab.id);
      await messenger.ExpressionSearchTools.loadAnotherTab(tab.id);//initWindow(tab.windowId);
      await messenger.ExpressionSearchTools.bindUI(tab.id);//initWindow(tab.windowId);
    };
    tabs = await messenger.tabs.query({ type: "calendar" });
    for (let tab of tabs) {
      messenger.ExpressionSearchTools.addCalendarSearch(tab.id);
      //      console.log("main addCalendarSearch");
    };

    tabs = await messenger.tabs.query({ type: "tasks" });
    for (let tab of tabs) {
      messenger.ExpressionSearchTools.addTaskSearch(tab.id);
    };

  };

  function XNoteInstallationChangeI(info) {
    if (info.id == "xnote@froihofer.net") {
      //     console.log("XNote installed:", info.enabled, info);
      messenger.ExpressionSearch.setXNoteInstalled(info.enabled);
    };
  };
  function XNoteInstallationChangeU(info) {
    if (info.id == "xnote@froihofer.net") {
      //      console.log("XNote uninstalled:", info.enabled, info);
      messenger.ExpressionSearch.setXNoteInstalled(info.enabled);
    };
  };
  function XNoteInstallationChangeE(info) {
    if (info.id == "xnote@froihofer.net") {
      //      console.log("XNote enabled:", info.enabled, info);
      messenger.ExpressionSearch.setXNoteInstalled(info.enabled);
    };
  };
  function XNoteInstallationChangeD(info) {
    if (info.id == "xnote@froihofer.net") {
      //      console.log("XNote disabled:", info.enabled, info);
      messenger.ExpressionSearch.setXNoteInstalled(info.enabled);
    };
  };

  browser.management.onInstalled.addListener(XNoteInstallationChangeI);
  browser.management.onUninstalled.addListener(XNoteInstallationChangeU);
  browser.management.onEnabled.addListener(XNoteInstallationChangeE);
  browser.management.onDisabled.addListener(XNoteInstallationChangeD);
  messenger.windows.onCreated.addListener(async (window) => {
    // initWindow() knows if the window needs init
    //      console.log("Wnd created");
    //messenger.ExpressionSearch.initWindow(window.id);
    //115??  messenger.ExpressionSearchTools.initWindow(window.id);
    /*
       if (window.type =="normal") {
//         console.log("normal Wnd created");
         await wait(1500);
        await    messenger.ExpressionSearch.initWindow(window.id);
       await   messenger.ExpressionSearchTools.initWindow(window.id);
     let wnd = await messenger.windows.get(window.id, {populate: true});
     //    messenger.ExpressionSearch.loadAnotherTab(wnd.tabs[0].id); 
         for (let tab of wnd.tabs) {
           await messenger.ExpressionSearch.insertSearchbox(tab.id);
         };
       //    await messenger.ExpressionSearch.initWindow(window.id);
     //    await messenger.ExpressionSearchTools.initWindow(window.id);
       };
       */
  });


  messenger.tabs.onCreated.addListener(async (tab) => {
    // initWindow() knows if the window needs init
    //re-add filter
    // await messenger.ExpressionSearch.addExpressionSearchFilter();
    //              console.log("tab created", tab);
    //      console.log("mailtab onCreated", tab.mailTab);
    let realTab = tab;//await messenger.tabs.get(tab.tabId);
    //    console.log("oncreated", tab, realTab);
    if (realTab.type == "calendar") {
      messenger.ExpressionSearchTools.addCalendarSearch(tab.id);
      //            console.log("tab oncr addCalendarSearch");
    };

    if (realTab.type == "tasks") {
      messenger.ExpressionSearchTools.addTaskSearch(tab.id);
    };

    if (tab.mailTab) {
      await wait(500);
      await messenger.ExpressionSearch.loadAnotherTab(tab.id);
      await messenger.ExpressionSearchTools.loadAnotherTab(tab.id);//initWindow(tab.windowId);
      await messenger.ExpressionSearchTools.bindUI(tab.id);//initWindow(tab.windowId);
      //     messenger.ExpressionSearchTools.loadAnotherTab(tab.id);
    };
    //    messenger.ExpressionSearchTools.initWindow(window.id);  //115??  
    //  await messenger.ExpressionSearch.insertSearchbox(tab.id);

    // if (tab.mailTab) await messenger.ExpressionSearch.initAnotherTab(tab.windowId);

  });



  messenger.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
    //    console.log("tab updated", tabId, changeInfo, tab);
    let realTab = tab;//await messenger.tabs.get(tabId);
    //        console.log("onupdated", tab, realTab, tabId);
    if (realTab.type == "calendar") {
      messenger.ExpressionSearchTools.addCalendarSearch(tab.tabId);
      //            console.log("tab onup addCalendarSearch");
    };
    if (realTab.type == "tasks") {
      messenger.ExpressionSearchTools.addTaskSearch(tab.id);
    };

  });


  messenger.tabs.onActivated.addListener(async (tab) => {
    // initWindow() knows if the window needs init

    let realTab = await messenger.tabs.get(tab.tabId);
    //        console.log("onactivted", tab, realTab);
    if (realTab.type == "calendar") {
      messenger.ExpressionSearchTools.addCalendarSearch(tab.tabId);
      //            console.log("tab onavct addCalendarSearch");
    };
    if (realTab.type == "tasks") {
      messenger.ExpressionSearchTools.addTaskSearch(tab.tabId);
    };

    let mailT = await messenger.mailTabs.getCurrent();
    if (mailT) {
      currentSelectedFolder = mailT.displayedFolder;
      //      await messenger.ExpressionSearchTools.loadAnotherTab(tab.id);//initWindow(tab.windowId);

    };
    //  console.log("tab onActivated", realTab.mailTab);
    // if (realTab.mailTab) await messenger.ExpressionSearch.initTab(tab.windowId);
    //115??  await messenger.ExpressionSearchTools.initWindow(window.id);
  });


  messenger.mailTabs.onDisplayedFolderChanged.addListener(async (tab, displayedFolder) => {
    currentSelectedFolder = displayedFolder;
    let lastSearchvalue = await messenger.storage.local.get("lastSearchvalue");
    //    console.log("onDisplayedFolderChanged fromtStor", currentSelectedFolder, lastSearchvalue, lastSearchvalue.lastSearchvalue);
    /*
          await wait(500);
          await messenger.ExpressionSearch.loadAnotherTab(tab.id);
          await messenger.ExpressionSearchTools.loadAnotherTab(tab.id);//initWindow(tab.windowId);
          await messenger.ExpressionSearchTools.bindUI(tab.id);//initWindow(tab.windowId);
    */
    await messenger.ExpressionSearch.showVirtualFolderSearchBtn(tab.id, displayedFolder.isVirtual);

    if (displayedFolder.isVirtual) {

    } else {
      await messenger.ExpressionSearch.setSearchValueIfSticky(lastSearchvalue.lastSearchvalue?.toString() || "");
    };
  });

  messenger.windows.onRemoved.addListener((window) => {
    // initWindow() knows if the window needs init
    //   console.log("onRemoved");
  });
};

await main();




