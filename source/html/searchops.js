
/*
 * License:  see License.txt

 * Creative Commons (CC BY-ND 4.0):
 *      Attribution-NoDerivatives 4.0 International (CC BY-ND 4.0) 
 
 * Copyright: Klaus Buecher/opto 2021
 * Contributors:  see Changes.txt
 */


var inp = document.getElementById("search");


addEventListener("click", async (event) => {
  if (event.target.id.startsWith("donate")) {

    messenger.windows.openDefaultBrowser("https://www.paypal.com/cgi-bin/webscr?cmd=_s-xclick&hosted_button_id=6K57TUFSNMVSJ&source=url");
  };
  if (event.target.id.startsWith("moreaddons")) {

    // await browser.tabs.create({ url: "/popup/installed.html" });
    let headqq = document.getElementById("optoaddons");
    //  console.log("head", headqq, document);
    headqq.scrollIntoView();
    ;//  messenger.windows.openDefaultBrowser("https://www.google.de");
  };

  if (event.target.id.startsWith("expand")) {

    // await browser.tabs.create({ url: "/popup/installed.html" });
    let headqq = document.getElementById("coll");
    //    console.log("head", headqq, document);
    headqq.style.display = "block";
    headqq = document.getElementById("expand");
    headqq.style.display = "none";
    ;//  messenger.windows.openDefaultBrowser("https://www.google.de");
  };

  if (event.target.id.startsWith("greetingspage")) {

    messenger.tabs.create({ url: "update.html" });
  };
  if (event.target.id.startsWith("addon")) {
    //console.log("ev", event);

    messenger.tabs.create({ url: event.target.value });
  };


});

inp.addEventListener("keyup", async (event) => {
  // if (event.key == " ") 
  {
    if (event.key == "Escape") inp.value="";
    messenger.ExpressionSearch.setSearchValue(inp.value);
  };
}, false);

addEventListener("load", async (event) => {
  //console.log("load");
  //let comms = await browser.commands.getAll();
  //console.log("comm", comms);
  let buttons = document.querySelectorAll("button");
  //  console.log("all", buttons);
  buttons[0].addEventListener("click", (e) => {  //Up
    //console.log("butt", e.target.textContent);
    //console.log("inp", inp);
    // messenger.Utilities.openSearchInTab();
    //if ()
    messenger.ExpressionSearch.scrollMessageList(1, -1, 1);
  }, true);
  buttons[1].addEventListener("click", (e) => {   //Down
    //console.log("butt", e.target.textContent);
    //console.log("inp", inp);
    // messenger.Utilities.openSearchInTab();
    //if ()
    messenger.ExpressionSearch.scrollMessageList(1, 1, 1);
  }, true);

  for (let i = 2; i < buttons.length; i++) {
    //   console.log("button", buttons[i]);
    buttons[i].addEventListener("click", (e) => {
      //console.log("butt", e.target.textContent);
      //console.log("inp", inp);
      // messenger.Utilities.openSearchInTab();
      //if ()
      inp.value += " " + e.target.getAttribute("data");
      if (e.target.getAttribute("data") !="-")  inp.value += ":";
      messenger.ExpressionSearch.setSearchValue(inp.value);
      inp.focus();
    }, true);

  };
  messenger.ExpressionSearch.getNotes();
  let inp = document.getElementById("search");
  inp.focus();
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
