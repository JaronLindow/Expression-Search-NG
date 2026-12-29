
/*
 * License:  see License.txt

 * Creative Commons (CC BY-ND 4.0):
 *      Attribution-NoDerivatives 4.0 International (CC BY-ND 4.0) 
 
 * Copyright: Klaus Buecher/opto 2021
 * Contributors:  see Changes.txt
 */




addEventListener("load", async (event) => {
//  console.log("load");
  let me = await messenger.tabs.getCurrent();
  await messenger.runtime.sendMessage({command:"opensearchInTab"});
  await messenger.tabs.remove(me.id);
/*
//   let actTab = await messenger.mailTabs.query({windowId: WINDOW_ID_CURRENT});
   let actTab = await messenger.mailTabs.query({currentWindow: true});
 //  let actTab = await messenger.mailTabs.query({lastFocusedWindow: true});
//   console.log("actTab", actTab);
   if (actTab.length) {
//let selFolders = await messenger.mailTabs.getSelectedFolders(actTab.id); 
//if (selFolders.length)
 messenger.ExpressionSearchTools.openSearchInTab(actTab[0].displayedFolder.accountId,actTab[0].displayedFolder.path );   // use first selected folder
;
   };
//  messenger.ExpressionSearchTools.openSearchInTab();
*/
});


async function handleMessage(request, sender, sendResponse) {
  command = request.command;
  if (command == "options-setXNote") {
    let xnoteBtn = window.document.getElementById("xnote");
    xnoteBtn.click();
    window.focus();
  }
}

  messenger.runtime.onMessage.addListener(handleMessage);
