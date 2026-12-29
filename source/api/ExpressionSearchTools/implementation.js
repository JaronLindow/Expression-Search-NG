/*
 * MPL2
 * Copyright: Klaus Buecher/opto 2021-2025 (except Thunderbird Experiment example code)
 */

"use strict";

// Using a closure to not leak anything but the API to the outside world.
(function (exports) {

  var { ExtensionCommon } = ChromeUtils.importESModule(
    "resource://gre/modules/ExtensionCommon.sys.mjs"
  );;
  var { ExtensionUtils } = ChromeUtils.importESModule(
    "resource:///modules/ExtensionUtils.sys.mjs"
  );


  var { QuickFilterManager } = ChromeUtils.importESModule(
    "resource:///modules/QuickFilterManager.sys.mjs"
  );

  var { ExtensionParent } = ChromeUtils.importESModule(
    "resource://gre/modules/ExtensionParent.sys.mjs"
  );
  var extension = ExtensionParent.GlobalManager.getExtension("expressionsearch@opto.one");
  var query = "?" + extension.manifest.version;


  /**/

  var mail3Pane1 = Services.wm.getMostRecentWindow("mail:3pane");

  if (!mail3Pane1.customElements.get("toggle-button1")) {
    class ToggleButton1 extends mail3Pane1.HTMLButtonElement {
      constructor() {
        super();
        this.pressed = false;
        this.addEventListener("click", () => {
          this.pressed = !this.pressed;
          updateUnifinderFilterTextNew();
        });
      }

      connectedCallback() {
        this.setAttribute("is", "toggle-button1");
        if (!this.hasAttribute("aria-pressed")) {
          this.pressed = false;
        }
      }

      attributeChangedCallback(name, oldValue, newValue) {
        //        console.log("button pressed.", name);
        updateUnifinderFilterTextNew();

      }


      get pressed() {
        return this.getAttribute("aria-pressed") === "true";
      }

      set pressed(value) {
        this.setAttribute("aria-pressed", value ? "true" : "false");
      }

      static get observedAttributes() {
        return ["aria-pressed"];
      }

    }


    mail3Pane1.customElements.define("toggle-button1", ToggleButton1, { extends: "button" });
  };


  if (!mail3Pane1.customElements.get("toggle-button2")) {
    class ToggleButton2 extends mail3Pane1.HTMLButtonElement {
      constructor() {
        super();
        this.pressed = false;
        this.addEventListener("click", () => {
          this.pressed = !this.pressed;
          let tTree = taskSearchWin.document.getElementById("calendar-task-tree");
          taskSearchWin.taskViewUpdate(tTree.mFilter);
        });
      }

      connectedCallback() {
        this.setAttribute("is", "toggle-button2");
        if (!this.hasAttribute("aria-pressed")) {
          this.pressed = false;
        }
      }

      attributeChangedCallback(name, oldValue, newValue) {
        //        console.log("button pressed.", name);
        taskSearchWin.taskViewUpdate();

      }


      get pressed() {
        return this.getAttribute("aria-pressed") === "true";
      }

      set pressed(value) {
        this.setAttribute("aria-pressed", value ? "true" : "false");
        taskSearchWin.setTimeout(taskSearchWin.taskViewUpdate, 400);
      }

      static get observedAttributes() {
        return ["aria-pressed"];
      }

    }
    mail3Pane1.customElements.define("toggle-button2", ToggleButton2, { extends: "button" });
  };

  //from WindowListener (J.Bieling), also MPL2
  function getThunderbirdVersion() {
    let parts = Services.appinfo.version.split(".");
    return {
      major: parseInt(parts[0]),
      minor: parseInt(parts[1]),
      revision: parts.length > 2 ? parseInt(parts[2]) : 0,
    }
  };

  var isSuperNova = getThunderbirdVersion().major > 114;
  var repButton = null;
  var repButtons = [];
  var locButton, urlButton, titleButton, descriptionButton, catButton, caseButton, startWithButton, notButton;
  var taskLocButton, taskUrlButton, taskTitleButton, taskDescriptionButton, taskCatButton, taskCaseButton, taskStartWithButton, taskNotButton;



  async function wait(t, window) {
    //	let t = 5000;
    await new Promise(resolve => window.setTimeout(resolve, t));
  }


  /**
   * Checks if a string is a valid regex literal representation like "/abc/i"
   * @param {string} str - The string to check
   * @returns {boolean} - True if it is a valid regex literal
   */
  function isValidRegexLiteralString(str) {
    if (typeof str !== 'string') return false;
    //    console.log("isRE?", str);

    // Must start and end with /, with optional flags
    const match = str.match(/^\/(.+)\/([gimsuy]*)$/);
    if (!match) {
      startWithButton.disabled = false;
      caseButton.disabled = false;
      return false;
    };

    const pattern = match[1];
    const flags = match[2];

    try {
      // Try to construct a RegExp — will throw if invalid
      let res = new RegExp(pattern, flags);
      startWithButton.disabled = true;
      caseButton.disabled = true;
      return res;//true;
    } catch (err) {
      startWithButton.disabled = false;
      caseButton.disabled = false;

      return false;
    }
  }



  function isRegEx(pattern) {
    let regex;
    try {
      // Convert string pattern to RegExp if needed
      //     regex = pattern instanceof RegExp ? pattern : new RegExp(pattern);
      "test".endsWith(pattern);
    } catch {
      // Invalid regex pattern
      return true;
    }
    return false;
  }

  /**
   * Converts a string to a boolean value.
   * Accepts "true" / "false" (case-insensitive) and trims whitespace.
   * Returns null for invalid inputs.
   */
  function stringToBool(str) {
    if (typeof str !== 'string') return null; // Only process strings
    const normalized = str.trim().toLowerCase();

    if (normalized === 'true') return true;
    if (normalized === 'false') return false;

    return null; // Invalid boolean string
  }




  /**
 * Inverts a boolean only if condition is true.
 * @param {boolean} value - The boolean to potentially invert.
 * @param {boolean} shouldInvert - If true, the value will be inverted.
 * @returns {boolean} - The possibly inverted boolean.
 */
  function conditionalInvert(value, shouldInvert) {
    if (typeof value !== "boolean" || typeof shouldInvert !== "boolean") {
      throw new TypeError("Both parameters must be boolean values");
    }
    return shouldInvert ? !value : value;
  }


  function init_qfbNotRepliedButtonInTab(tabId) {


    //  console.log("notreplied win", wind, wind.document, Ci.nsMsgMessageFlags.Replied);
    //102  let hbox = wind.document.getElementById("quick-filter-bar-collapsible-buttons");
    //102  let hbox = wind.document.getElementById("quickFilterBarContainer");
    /*  */
    let wnd3pn = wind.gTabmail.tabInfo.find(
      t => t.mode.name == "mail3PaneTab"
    ).chromeBrowser.contentWindow;

    //  debugger;
    let wind = tabAbout3pane;
    let hbox = wind.document.getElementById("quick-filter-bar-collapsible-buttons") /*<115*/ || wnd3pn.document.getElementById("qfb-attachment");//"quickFilterBarContainer");
    // console.log("hbox", hbox);
    //102  repButton = wind.document.createXULElement("toolbarbutton");
    repButton = wind.document.createElement("button", { is: "toggle-button" });
    repButton.id = "exp-search-qfb-unreplied";
    //repButton.setAttribute("type", "checkbox");
    repButton.setAttribute("label", "Unreplied");
    repButton.setAttribute("title", "Unreplied");
    repButton.setAttribute("aria-pressed", "false");
    repButton.textContent = "Unreplied";
    repButton.setAttribute("tooltiptext", "Filter for unreplied messages");
    //102 repButton.setAttribute("crop", "none");

    repButton.setAttribute("class", "button collapsible-button icon-button check-button");  // icon-button icon-only

    // repButton.setAttribute("image", "resource://expressionsearch/skin/noreply1black.svg");
    //102  repButton.class = "toolbarbutton-1";
    repButton.class = "button collapsible-button icon-button check-button";
    //102  repButton.setAttribute("style", "min-width:16px");
    //102 hbox.appendChild(repButton);
    let newb = hbox.insertAdjacentElement("afterend", repButton);
    repButtons.push(repButton);
    //    console.log("unrep", newb);

  };

  function init_qfbNotRepliedButton(wind) {
    //  console.log("notreplied win", wind, wind.document, Ci.nsMsgMessageFlags.Replied);
    //102  let hbox = wind.document.getElementById("quick-filter-bar-collapsible-buttons");
    //102  let hbox = wind.document.getElementById("quickFilterBarContainer");
    let wnd3pn = null; /*wind.gTabmail.tabInfo.find(
      t => t.mode.name == "mail3PaneTab"
    ).chromeBrowser.contentWindow;
    */
    //  debugger;
    //    console.log("initButt", wind);

    //128:
    let hbox = //wind.document.getElementById("quick-filter-bar-collapsible-buttons");
      // /*<115*/ || wnd3pn.
      wind.document.getElementById("qfb-attachment");//"quickFilterBarContainer");
    //    console.log("hbox", hbox);
    //102  repButton = wind.document.createXULElement("toolbarbutton");
    repButton = wind.document.createElement("button", { is: "toggle-button" });
    repButton.id = "exp-search-qfb-unreplied";
    //repButton.setAttribute("type", "checkbox");
    //    repButton.setAttribute("label", "Unreplied");
    repButton.setAttribute("title", "Show only unreplied messages");//tooltip
    repButton.setAttribute("aria-pressed", "false");
    //    repButton.textContent = "Unreplied";
    //  repButton.setAttribute("tooltiptext", "Filter for unreplied messages");
    //102 repButton.setAttribute("crop", "none");

    repButton.setAttribute("class", "button collapsible-button icon-button check-button ");  // icon-button icon-only

    // repButton.setAttribute("image", "resource://expressionsearch/skin/noreply1black.svg");
    //102  repButton.class = "toolbarbutton-1";
    repButton.class = "button collapsible-button icon-button check-button";
    //102  repButton.setAttribute("style", "min-width:16px");
    //102 hbox.appendChild(repButton);
    let repButtonImg = wind.document.createElement("img");
    repButtonImg.src = "resource://expressionsearch/skin/noreply1black.svg";
    repButton.appendChild(repButtonImg);
    let newb = hbox.insertAdjacentElement("afterend", repButton);
    repButtons.push(repButton);
    //    console.log("unrep", newb);

  };

  var calSearchWin = null;
  var calSearches = [];
  var catButtonPressed = false;
  var notButtonPressed = false;
  var taskSearchWin = null;
  var taskSearches = [];
  var taskCatButtonPressed = false;
  var taskNotButtonPressed = false;
  /**
   * Update the text used for filtering events in the unifinder based on the value
   * in the search box.
   */
  function updateUnifinderFilterTextNew() {
    const filteredView = calSearchWin.getUnifinderView();
    //    console.log("filteredView", filteredView);
    calSearches = [];


    if (titleButton?.pressed) calSearches.push("SUMMARY");
    if (descriptionButton?.pressed) calSearches.push("DESCRIPTION");
    if (locButton?.pressed) calSearches.push("LOCATION");
    if (urlButton?.pressed) calSearches.push("URL");
    if (catButton?.pressed) catButtonPressed = true; else catButtonPressed = false;
    if (notButton?.pressed) notButtonPressed = true; else notButtonPressed = false;
    //     if (stringToBool(notButton?.ariaPressed)) notButtonPressed = true; else notButtonPressed = false;
    const searchBox = calSearchWin.document.getElementById("unifinder-search-field");
    //    console.log("search", searchBox.value, notButtonPressed);
    if (!searchBox.value) {
      filteredView.clearFiltering();
      return;
    };
    //    debugger;
    //    console.log("search", searchBox.value, notButtonPressed);

    // @see calFilter.textFilter()

    //     String.prototype.searchFct = str => (startWithButton?.pressed )? String.prototype.startsWith(str) : String.prototype.includes(str);;

    /*    if (isRegEx(str)) {
          let rE = new RegExp(pattern);
          if (rE.test(str)) return true;
        };
        */

    var isRE = isValidRegexLiteralString(searchBox.value);//isRegEx(searchBox.value);
    //    console.log("isRE", isRE, searchBox.value);
    var rE;
    //   if (isRE) rE = new RegExp(searchBox.value);
    rE = isRE;
    // getter only    rE.ignoreCase = !caseButton?.pressed;

    var normalize = str => (!caseButton?.pressed) ? str.normalize().toLowerCase() : str.normalize();
    //    if (!caseButton?.pressed) normalize = str => str.normalize().toLowerCase(); else normalize = str => str.normalize();//const normalValue = normalize(searchBox.value);
    const normalValue = normalize(searchBox.value);
    filteredView.applyFiltering(item => {
      //   ["SUMMARY", "DESCRIPTION", "LOCATION", "URL"]
      let res1;
      var prop;

      if (isRE) {
        let mapA = calSearches   //prop = p; console.log("propmap", prop, item.getProperty(p));
          .map(p => { return item.getProperty(p) });
        //        console.log("mapA", mapA);
        res1 = false;
        mapA.forEach((el) => {
          if (el != null) {
            //console.log("prop", el, rE.test(el));
            res1 = res1 | conditionalInvert(rE.test(el), notButtonPressed); return res1;
          }
        })
        if (catButtonPressed) res1 = res1 |
          item.getCategories().some(cat => cat && conditionalInvert(rE.test(cat), notButtonPressed));
        /*
                  res1 = calSearches
             .map(p => { prop = p; console.log("propmap", prop, item.getProperty(p));item.getProperty(p) })
             .some(v => { console.log("prop", prop, v, rE.test(v)); false });  //v && rE.test(v)
           //|
         
                   if (catButtonPressed) res1 = res1 |
                     item.getCategories().some(cat => cat && conditionalInvert(rE.test(cat), notButtonPressed));
                     */
        return res1; //on RegEx, no further test

      }
      if (!startWithButton?.pressed) {
        res1 = calSearches
          .map(p => item.getProperty(p))
          .some(v => v && conditionalInvert(normalize(v).includes(normalValue), notButtonPressed));
        //|
        if (catButtonPressed) res1 = res1 |
          item.getCategories().some(cat => cat && conditionalInvert(normalize(cat).includes(normalValue), notButtonPressed));
      }
      else {
        res1 = calSearches
          .map(p => item.getProperty(p))
          .some(v => v && conditionalInvert(normalize(v).startsWith(normalValue), notButtonPressed));
        //|
        if (catButtonPressed) res1 = res1 |
          item.getCategories().some(cat => cat && conditionalInvert(normalize(cat).startsWith(normalValue), notButtonPressed));

      };
      return res1;
    }
    );

    if (catButtonPressed) {
      //     filteredView.applyFiltering(item => item.getCategories().some(cat => normalize(cat).includes(normalValue)));
    };
  }


  function init_calSearch(wind) {
    //  console.log("notreplied win", wind, wind.document, Ci.nsMsgMessageFlags.Replied);
    //102  let hbox = wind.document.getElementById("quick-filter-bar-collapsible-buttons");
    //102  let hbox = wind.document.getElementById("quickFilterBarContainer");
    let wnd3pn = null; /*wind.gTabmail.tabInfo.find(
      t => t.mode.name == "mail3PaneTab"
    ).chromeBrowser.contentWindow;
    */
    //  debugger;
    //    console.log("initCalButt", wind);

    //128:
    calSearchWin = wind;

    let hbox1 = //wind.document.getElementById("quick-filter-bar-collapsible-buttons");
      // /*<115*/ || wnd3pn.
      wind.document.getElementById("unifinder-search-field");//"quickFilterBarContainer");
    //    console.log("hbox", hbox1);
    //!
    hbox1.removeEventListener("input", wind.updateUnifinderFilterText);
    //!
    hbox1.addEventListener("input", updateUnifinderFilterTextNew);
    //      hbox1.oncommand = () => {console.log("test");};
    let hbox = //wind.document.getElementById("quick-filter-bar-collapsible-buttons");
      // /*<115*/ || wnd3pn.
      wind.document.getElementById("unifinder-searchBox");//"quickFilterBarContainer");
    //    console.log("hbox", hbox);
    //102  repButton = wind.document.createXULElement("toolbarbutton");
    let calsearchDiv = wind.document.createElement("div");
    calsearchDiv.id = "exp-search-calendar-search";
    calsearchDiv.height = "16px !important;";
    //    calsearchDiv.textContent="test";



    repButton = wind.document.createElement("button", { is: "toggle-button1" });
    repButton.id = "exp-search-calendar-not";
    repButton.setAttribute("title", "not ...");//tooltip
    //    repButton.setAttribute("aria-pressed", "false");
    repButton.setAttribute("class", "button collapsible-button icon-button check-button ");  // icon-button icon-only

    repButton.class = "button collapsible-button icon-button check-button";
    repButton.pressed = false;
    repButton.setAttribute("style", "height:16px !important;");
    let repButtonImg = wind.document.createElement("img");
    repButtonImg.src = "resource://expressionsearch/skin/iconmonstr-forbidden-5.svg";
    repButtonImg.width = 16;
    repButton.appendChild(repButtonImg);
    repButtons.push(repButton);
    hbox1.parentNode.insertBefore(repButton, hbox1);
    notButton = repButton;
    //    notButton.addEventListener("click", updateUnifinderFilterTextNew);



    repButton = wind.document.createElement("button", { is: "toggle-button1" });
    //    repButton = wind.document.createElement("toggle-button1");
    //   repButton = wind.document.createElement("button");
    repButton.id = "exp-search-calendar-category";
    repButton.setAttribute("title", "Starts with ...");//tooltip
    //    repButton.setAttribute("aria-pressed", "false");
    repButton.setAttribute("class", "button collapsible-button icon-button check-button ");  // icon-button icon-only

    repButton.class = "button collapsible-button icon-button check-button";
    repButton.pressed = false;
    repButton.setAttribute("style", "height:16px !important;");
    repButtonImg = wind.document.createElement("img");
    repButtonImg.src = "resource://expressionsearch/skin/noun-start-7052642.png";
    repButtonImg.width = 16;
    repButton.appendChild(repButtonImg);
    repButtons.push(repButton);
    calsearchDiv.appendChild(repButton);
    startWithButton = repButton;
    /**/
    repButton = wind.document.createElement("button", { is: "toggle-button1" });
    repButton.id = "exp-search-calendar-category";
    repButton.setAttribute("title", "Case sensitive search");//tooltip
    //    repButton.setAttribute("aria-pressed", "false");
    repButton.setAttribute("class", "button collapsible-button icon-button check-button ");  // icon-button icon-only

    repButton.class = "button collapsible-button icon-button check-button";
    repButton.pressed = false;
    repButton.setAttribute("style", "height:16px !important;");
    repButtonImg = wind.document.createElement("img");
    repButtonImg.src = "resource://expressionsearch/skin/noun-text-3548024.png";
    repButtonImg.width = 16;
    repButton.appendChild(repButtonImg);
    repButtons.push(repButton);
    calsearchDiv.appendChild(repButton);
    caseButton = repButton;


    titleButton = repButton = wind.document.createElement("button", { is: "toggle-button1" });
    repButton.id = "exp-search-calendar-title";
    repButton.setAttribute("title", "Search in event title");//tooltip
    //    repButton.setAttribute("aria-pressed", "false");
    repButton.setAttribute("class", "button collapsible-button icon-button check-button ");  // icon-button icon-only
    repButton.class = "button collapsible-button icon-button check-button";
    repButton.setAttribute("style", "height:16px !important;");
    //repButton.minHeight = 16; 
    repButton.pressed = true;
    repButtonImg = wind.document.createElement("img");
    repButtonImg.src = "resource://expressionsearch/skin/noun-headline-6368553.png";
    repButtonImg.width = 16;//setAttribute("style", "width:16");//style.width = 16;
    repButton.appendChild(repButtonImg);
    repButtons.push(repButton);
    calsearchDiv.appendChild(repButton);


    descriptionButton = repButton = wind.document.createElement("button", { is: "toggle-button1" });
    repButton.id = "exp-search-calendar-description";
    repButton.setAttribute("title", "Search in event description");//tooltip
    //    repButton.setAttribute("aria-pressed", "false");
    repButton.setAttribute("class", "button collapsible-button icon-button check-button ");  // icon-button icon-only
    repButton.class = "button collapsible-button icon-button check-button";
    repButton.setAttribute("style", "height:16px !important;");
    repButton.pressed = true;
    repButtonImg = wind.document.createElement("img");
    repButtonImg.src = "resource://expressionsearch/skin/noun-menu-2226796.png";
    //noun-text-6423270.png
    repButtonImg.width = 16;
    repButton.appendChild(repButtonImg);
    repButtons.push(repButton);
    calsearchDiv.appendChild(repButton);


    repButton = wind.document.createElement("button", { is: "toggle-button1" });
    repButton.id = "exp-search-calendar-location";
    repButton.setAttribute("title", "Search in event location");//tooltip
    //    repButton.setAttribute("aria-pressed", "false");
    repButton.setAttribute("class", "button collapsible-button icon-button check-button ");  // icon-button icon-only
    repButton.class = "button collapsible-button icon-button check-button";
    repButton.setAttribute("style", "height:16px !important;");
    repButton.pressed = true;
    repButtonImg = wind.document.createElement("img");
    repButtonImg.src = "resource://expressionsearch/skin/noun-location-1822288.png";
    repButtonImg.width = 16;
    repButton.appendChild(repButtonImg);
    repButtons.push(repButton);
    calsearchDiv.appendChild(repButton);
    locButton = repButton;

    repButton = wind.document.createElement("button", { is: "toggle-button1" });
    repButton.id = "exp-search-calendar-url";
    repButton.setAttribute("title", "Search in event URL");//tooltip
    //    repButton.setAttribute("aria-pressed", "false");
    repButton.setAttribute("class", "button collapsible-button icon-button check-button ");  // icon-button icon-only

    repButton.class = "button collapsible-button icon-button check-button";
    repButton.pressed = true;
    repButton.setAttribute("style", "height:16px !important;");
    repButtonImg = wind.document.createElement("img");
    repButtonImg.src = "resource://expressionsearch/skin/noun-url-3039074.png";
    repButtonImg.width = 16;
    repButton.appendChild(repButtonImg);
    repButtons.push(repButton);
    calsearchDiv.appendChild(repButton);
    urlButton = repButton;


    repButton = wind.document.createElement("button", { is: "toggle-button1" });
    repButton.id = "exp-search-calendar-category";
    repButton.setAttribute("title", "Search in category");//tooltip
    //    repButton.setAttribute("aria-pressed", "false");
    repButton.setAttribute("class", "button collapsible-button icon-button check-button ");  // icon-button icon-only

    repButton.class = "button collapsible-button icon-button check-button";
    repButton.pressed = false;
    repButton.setAttribute("style", "height:16px !important;");
    repButtonImg = wind.document.createElement("img");
    repButtonImg.src = "resource://expressionsearch/skin/noun-category-2955023.png";
    repButtonImg.width = 16;
    repButton.appendChild(repButtonImg);
    repButtons.push(repButton);
    calsearchDiv.appendChild(repButton);
    catButton = repButton;

    //   let newb = hbox.insertAdjacentElement("afterend", calsearchDiv);
    //   


    //all other positions kill the layout of the page in 140ff before 150
    let hbox5 = //wind.document.getElementById("quick-filter-bar-collapsible-buttons");
      // /*<115*/ || wnd3pn.
      //      wind.document.getElementById("unifinder-search-results-tree");//"quickFilterBarContainer");

      //    wind.document.getElementById("unifinder-searchBox");//"quickFilterBarContainer");
      wind.document.getElementById("bottom-events-box");//"quickFilterBarContainer");
    let newb = hbox5.insertAdjacentElement("beforebegin", calsearchDiv);

    //      hbox5.parentNode.insertBefore(repButton, hbox5);
    //          console.log("unrep", newb); 
    repButtons.push(calsearchDiv);
    //!    updateUnifinderFilterTextNew();

    //    wind.updateUnifinderFilterText = () => { console.log("test") };


    //   newb = hbox.insertAdjacentElement("afterend", repButton);

    //    console.log("unrep", newb);

  };

  function taskTextFilter(item) {
    if (!this.mFilterText) {
      return true;
    }

    taskSearches = [];
    if (taskTitleButton?.pressed) taskSearches.push("SUMMARY");
    if (taskDescriptionButton?.pressed) taskSearches.push("DESCRIPTION");
    if (taskLocButton?.pressed) taskSearches.push("LOCATION");
    if (taskUrlButton?.pressed) taskSearches.push("URL");
    if (taskCatButton?.pressed) taskCatButtonPressed = true; else taskCatButtonPressed = false;
    if (taskNotButton?.pressed) taskNotButtonPressed = true; else taskNotButtonPressed = false;

    //   const normalize = str => str.normalize().toLowerCase();
    var normalize = str => (!taskCaseButton?.pressed) ? str.normalize().toLowerCase() : str.normalize();

    const normalValue = normalize(this.mFilterText);
    if (!normalValue.trim()) {
      return true;
    }


    let res1;

    if (!taskStartWithButton?.pressed) {
      res1 = taskSearches
        .map(p => item.getProperty(p))
        //        .some(v => v && normalize(v).includes(normalValue))
        .some(v => v && conditionalInvert(normalize(v).includes(normalValue), taskNotButtonPressed));
      //|
      if (taskCatButtonPressed) res1 = res1 |
        //        item.getCategories().some(cat => cat && normalize(cat).includes(normalValue));
        item.getCategories().some(cat => cat && conditionalInvert(normalize(cat).includes(normalValue), taskNotButtonPressed));
    }
    else {
      res1 = taskSearches
        .map(p => item.getProperty(p))
        //        .some(v => v && normalize(v).startsWith(normalValue))
        .some(v => v && conditionalInvert(normalize(v).startsWith(normalValue), taskNotButtonPressed));
      //|
      if (taskCatButtonPressed) res1 = res1 |
        //        item.getCategories().some(cat => cat && normalize(cat).startsWith(normalValue));
        item.getCategories().some(cat => cat && conditionalInvert(normalize(cat).startsWith(normalValue), taskNotButtonPressed));

    };
    return res1;
    /*
        return (
          //      ["DESCRIPTION", "LOCATION", "URL"] //
          taskSearches
            .map(p => item.getProperty(p))
            .some(v => v && normalize(v).includes(normalValue)) ||
          item.getCategories().some(cat => normalize(cat).includes(normalValue))
        );
    
        */
  };

  function init_taskSearch(wind) {
    //  console.log("notreplied win", wind, wind.document, Ci.nsMsgMessageFlags.Replied);
    //102  let hbox = wind.document.getElementById("quick-filter-bar-collapsible-buttons");
    //102  let hbox = wind.document.getElementById("quickFilterBarContainer");
    let wnd3pn = null; /*wind.gTabmail.tabInfo.find(
      t => t.mode.name == "mail3PaneTab"
    ).chromeBrowser.contentWindow;
    */
    //  debugger;
    //        console.log("initTaskButt", wind);

    //128:
    taskSearchWin = wind;

    let hbox1 = //wind.document.getElementById("quick-filter-bar-collapsible-buttons");
      // /*<115*/ || wnd3pn.
      wind.document.getElementById("task-addition-box");//"task-text-filter-field");//"quickFilterBarContainer");
    //    console.log("hbox", hbox1);
    //    hbox1.removeEventListener("command", wind.updateUnifinderFilterText);
    //    hbox1.addEventListener("command", updateUnifinderFilterTextNew);
    //      hbox1.oncommand = () => {console.log("test");};
    let hbox = //wind.document.getElementById("quick-filter-bar-collapsible-buttons");
      // /*<115*/ || wnd3pn.
      //   wind.document.getElementById("unifinder-searchBox");//"quickFilterBarContainer");
      hbox1;
    //    console.log("hbox", hbox);
    //102  repButton = wind.document.createXULElement("toolbarbutton");
    let tasksearchDiv = wind.document.createElement("div");
    tasksearchDiv.id = "exp-search-task-search";
    tasksearchDiv.height = "16px !important;";

    let hbox2 = //wind.document.getElementById("quick-filter-bar-collapsible-buttons");
      // /*<115*/ || wnd3pn.
      wind.document.getElementById("task-text-filter-field");//"quickFilterBarContainer");

    repButton = wind.document.createElement("button", { is: "toggle-button2" });
    repButton.id = "exp-search-task-not";
    repButton.setAttribute("title", "not ...");//tooltip
    //    repButton.setAttribute("aria-pressed", "false");
    repButton.setAttribute("class", "button collapsible-button icon-button check-button ");  // icon-button icon-only

    repButton.class = "button collapsible-button icon-button check-button";
    repButton.pressed = false;
    repButton.setAttribute("style", "height:16px !important;");
    let repButtonImg = wind.document.createElement("img");
    repButtonImg.src = "resource://expressionsearch/skin/iconmonstr-forbidden-5.svg";
    repButtonImg.width = 16;
    repButton.appendChild(repButtonImg);
    repButtons.push(repButton);
    hbox2.parentNode.insertBefore(repButton, hbox2);
    taskNotButton = repButton;




    repButton = wind.document.createElement("button", { is: "toggle-button2" });
    repButton.id = "exp-search-task-category";
    repButton.setAttribute("title", "Starts with ...");//tooltip
    //    repButton.setAttribute("aria-pressed", "false");
    repButton.setAttribute("class", "button collapsible-button icon-button check-button ");  // icon-button icon-only

    repButton.class = "button collapsible-button icon-button check-button";
    repButton.pressed = false;
    repButton.setAttribute("style", "height:16px !important;");
    repButtonImg = wind.document.createElement("img");
    repButtonImg.src = "resource://expressionsearch/skin/noun-start-7052642.png";
    repButtonImg.width = 16;
    repButton.appendChild(repButtonImg);
    repButtons.push(repButton);
    tasksearchDiv.appendChild(repButton);
    taskStartWithButton = repButton;

    repButton = wind.document.createElement("button", { is: "toggle-button2" });
    repButton.id = "exp-search-task-category";
    repButton.setAttribute("title", "Case sensitive search");//tooltip
    //    repButton.setAttribute("aria-pressed", "false");
    repButton.setAttribute("class", "button collapsible-button icon-button check-button ");  // icon-button icon-only

    repButton.class = "button collapsible-button icon-button check-button";
    repButton.pressed = false;
    repButton.setAttribute("style", "height:16px !important;");
    repButtonImg = wind.document.createElement("img");
    repButtonImg.src = "resource://expressionsearch/skin/noun-text-3548024.png";
    repButtonImg.width = 16;
    repButton.appendChild(repButtonImg);
    repButtons.push(repButton);
    tasksearchDiv.appendChild(repButton);
    taskCaseButton = repButton;


    taskTitleButton = repButton = wind.document.createElement("button", { is: "toggle-button2" });
    repButton.id = "exp-search-task-title";
    repButton.setAttribute("title", "Search in event title");//tooltip
    //    repButton.setAttribute("aria-pressed", "false");
    repButton.setAttribute("class", "button collapsible-button icon-button check-button ");  // icon-button icon-only
    repButton.class = "button collapsible-button icon-button check-button";
    repButton.setAttribute("style", "height:16px !important;");
    //repButton.minHeight = 16; 
    repButton.pressed = true;
    repButtonImg = wind.document.createElement("img");
    repButtonImg.src = "resource://expressionsearch/skin/noun-headline-6368553.png";
    repButtonImg.width = 16;//setAttribute("style", "width:16");//style.width = 16;
    repButton.appendChild(repButtonImg);
    repButtons.push(repButton);
    tasksearchDiv.appendChild(repButton);


    taskDescriptionButton = repButton = wind.document.createElement("button", { is: "toggle-button2" });
    repButton.id = "exp-search-task-description";
    repButton.setAttribute("title", "Search in event description");//tooltip
    //    repButton.setAttribute("aria-pressed", "false");
    repButton.setAttribute("class", "button collapsible-button icon-button check-button ");  // icon-button icon-only
    repButton.class = "button collapsible-button icon-button check-button";
    repButton.setAttribute("style", "height:16px !important;");
    repButton.pressed = true;
    repButtonImg = wind.document.createElement("img");
    repButtonImg.src = "resource://expressionsearch/skin/noun-menu-2226796.png";
    //noun-text-6423270.png
    repButtonImg.width = 16;
    repButton.appendChild(repButtonImg);
    repButtons.push(repButton);
    tasksearchDiv.appendChild(repButton);


    repButton = wind.document.createElement("button", { is: "toggle-button2" });
    repButton.id = "exp-search-task-location";
    repButton.setAttribute("title", "Search in event location");//tooltip
    //    repButton.setAttribute("aria-pressed", "false");
    repButton.setAttribute("class", "button collapsible-button icon-button check-button ");  // icon-button icon-only
    repButton.class = "button collapsible-button icon-button check-button";
    repButton.setAttribute("style", "height:16px !important;");
    repButton.pressed = true;
    repButtonImg = wind.document.createElement("img");
    repButtonImg.src = "resource://expressionsearch/skin/noun-location-1822288.png";
    repButtonImg.width = 16;
    repButton.appendChild(repButtonImg);
    repButtons.push(repButton);
    tasksearchDiv.appendChild(repButton);
    taskLocButton = repButton;

    repButton = wind.document.createElement("button", { is: "toggle-button2" });
    repButton.id = "exp-search-task-url";
    repButton.setAttribute("title", "Search in event URL");//tooltip
    //    repButton.setAttribute("aria-pressed", "false");
    repButton.setAttribute("class", "button collapsible-button icon-button check-button ");  // icon-button icon-only

    repButton.class = "button collapsible-button icon-button check-button";
    repButton.pressed = true;
    repButton.setAttribute("style", "height:16px !important;");
    repButtonImg = wind.document.createElement("img");
    repButtonImg.src = "resource://expressionsearch/skin/noun-url-3039074.png";
    repButtonImg.width = 16;
    repButton.appendChild(repButtonImg);
    repButtons.push(repButton);
    tasksearchDiv.appendChild(repButton);
    taskUrlButton = repButton;


    repButton = wind.document.createElement("button", { is: "toggle-button2" });
    repButton.id = "exp-search-task-category";
    repButton.setAttribute("title", "Search in category");//tooltip
    //    repButton.setAttribute("aria-pressed", "false");
    repButton.setAttribute("class", "button collapsible-button icon-button check-button ");  // icon-button icon-only

    repButton.class = "button collapsible-button icon-button check-button";
    repButton.pressed = false;
    repButton.setAttribute("style", "height:16px !important;");
    repButtonImg = wind.document.createElement("img");
    repButtonImg.src = "resource://expressionsearch/skin/noun-category-2955023.png";
    repButtonImg.width = 16;
    repButton.appendChild(repButtonImg);
    repButtons.push(repButton);
    tasksearchDiv.appendChild(repButton);
    taskCatButton = repButton;

    let newb = hbox.insertAdjacentElement("afterend", tasksearchDiv);
    repButtons.push(tasksearchDiv);
    taskSearchWin.taskViewUpdate();
    //    updateUnifinderFilterTextNew();

    //    wind.updateUnifinderFilterText = () => { console.log("test") };


    //   newb = hbox.insertAdjacentElement("afterend", repButton);

    //    console.log("unrep", newb);

  };

  function waitForElement(selector, document) {
    //    console.log("waitForElem");
    // 2026-12-29 - also find a part of the quick filter bar after the bar was moved to the main
    // window (toolbar layout: only the lookup by id sees it), and take MutationObserver from the document's
    // window: it does not exist in this script ("MutationObserver is not defined")
    const find = () => document.querySelector(selector) || (selector.startsWith("#") ? document.getElementById(selector.slice(1)) : null);
    return new Promise(resolve => {
      let found = find();
      if (found) {
        //        console.log("found:", selector);
        return resolve(found);
      }

      let observer = new document.defaultView.MutationObserver(mutations => {
        let node = find();
        if (node) {
          //          console.log("found:", selector);
          observer.disconnect();
          resolve(node);
        }
      });

      // If you get "parameter 1 is not of type 'Node'" error, see https://stackoverflow.com/a/77855838/492336
      observer.observe(document.body, {
        childList: true,
        subtree: true
      });
    });
  };


  function defineFilterNotReplied(wind) {
    let filterDef = QuickFilterManager.filterDefsByName["expression-search-unreplied"];
    //    console.log("filterdef already?", filterDef, QuickFilterManager);
    if (!filterDef) {
      //     console.log("adding filter unrepl");
      // this is inspired by Philip Kewisch and originally copied from QFM, but adjusted for nsMsgMessageFlags.Replied 
      let domId = "exp-search-qfb-unreplied";
      let filterDefs = QuickFilterManager.filterDefsByName;
      //      console.log("filterdefsbyname", filterDefs);
      QuickFilterManager.defineFilter({
        name: "expression-search-unreplied",
        domId: domId,
        appendTerms(aTermCreator, aTerms, aFilterValue) {
          let term, value;
          term = aTermCreator.createTerm();
          term.attrib = Ci.nsMsgSearchAttrib.MsgStatus;
          value = term.value;
          value.attrib = term.attrib;
          value.status = Ci.nsMsgMessageFlags.Replied;
          term.value = value;
          //which way to define the button:
          //     term.op = aFilterValue ? Ci.nsMsgSearchOp.Is : Ci.nsMsgSearchOp.Isnt;
          term.op = aFilterValue ? Ci.nsMsgSearchOp.Isnt : Ci.nsMsgSearchOp.Is;
          term.booleanAnd = true;
          aTerms.push(term);
        },
      });


      //102  wind.QuickFilterBarMuxer._bindUI();
      /*    let wnd3pn = wind.gTabmail.tabInfo.find(
            t => t.mode.name == "mail3PaneTab"
          ).chromeBrowser.contentWindow;
          waitForElement("#" + domId, wnd3pn.document).then(elm => wnd3pn.quickFilterBar._bindUI());
      */
      //128
      //     waitForElement("#" + domId, wind.document).then(elm => wind.quickFilterBar._bindUI());
      //    wnd3pn.quickFilterBar._bindUI();


      //  console.log("defineFilterNotReplied");
    };

    /*??
    waitForElement("#exp-search-qfb-unreplied", wind.document).then(elm => {
//      console.log("waitfor resolved", elm);
      wind.quickFilterBar._bindUI()
    });
??*/
  };

  var ExpressionSearchTools = class extends ExtensionCommon.ExtensionAPI {
    onShutdown(isAppShutdown) {
      //NOTE: Out expressionsearch resource:// url gets unloaded and unregistered
      //      in onShutdown() of the ExpressionSearch API. There is no strict
      //      determination, which API gets unloaded first. There is a high chance
      //      that it is no longer available here and should not be used!

      //debugger;
      //          console.log("removing ExpressionSearchTools", repButtons);
      if (isAppShutdown) {
        return; // the application gets unloaded anyway
      };
      QuickFilterManager.killFilter("expression-search-unreplied");
      repButtons.forEach(element => {
        if (element != null) element.remove();

      });


      Services.obs.notifyObservers(null, "startupcache-invalidate", null);
      Services.obs.notifyObservers(null, "chrome-flush-caches", null);
      //    console.log("Expression Search Tools/ Google Mail UI shutdown");
    }

    getAPI(context) {
      return {
        ExpressionSearchTools: {
          domId: "exp-search-qfb-unreplied",
          calSearchId: "exp-search-calendar-search",

          bindUI: async function (tabId) {
            let tabObject = context.extension.tabManager.get(tabId);
            let realTab = tabObject.nativeTab;
            let tabAbout3pane = realTab.chromeBrowser.contentWindow;
            let elem = await waitForElement("#exp-search-qfb-unreplied", tabAbout3pane.document);
            //              console.log("waitfor resolved", elem);


            elem = await waitForElement("#expression-search-textbox", tabAbout3pane.document);
            //              console.log("waitfor2 resolved", elem);
            tabAbout3pane.quickFilterBar._bindUI()


            //          wind.quickFilterBar._bindUI();

          },
          setXNote: async function (id, note) {
            let { xnote } = ChromeUtils.importESModule(
              "resource://expressionsearch/modules/xnotestore.sys.mjs" + query
            );;
            xnote.notes[id] = note;
            //       console.log("xn", id, xnote.notes[id]);
          },

          deleteXNote: async function (id) {
            let { xnote } = ChromeUtils.importESModule(
              "resource://expressionsearch/modules/xnotestore.sys.mjs" + query
            );;
            delete xnote.notes[id];
            //    xnote.notes.splice(id, 1);// = xnote.notes.filter(item => item !== id.toString());
          },

          initWindow: async function (windowId) {
            //        console.log("initwindow  tools");
            //            debugger;

            let domWindow = context.extension.windowManager.get(windowId).window;
            let type = domWindow.document.URL;
            //           console.log("windType", domWindow, type);
            init_qfbNotRepliedButton(domWindow);
            defineFilterNotReplied(domWindow);
            //           console.log("expsearchtools init done");
          },

          loadAnotherTab: async function (tabId) {
            //            console.log("loadAnotherTab");
            //            let { ExpressionSearchChrome } = ChromeUtils.import("resource://expressionsearch/modules/ExpressionSearchChrome.jsm");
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
            //            ExpressionSearchChrome.LoadTab(tabAbout3pane);//(wnd3pn);
            let exprNoReply = tabAbout3pane.document.getElementById(ExpressionSearchTools.domId);
            //           console.log("tabLoad", tabId, exprNoReply, realTab, tabAbout3pane);
            if (!exprNoReply) {
              //             console.log("initNoReplButtFilt");
              init_qfbNotRepliedButton(tabAbout3pane);
              await wait(400, tabAbout3pane);
              let elem = await waitForElement("#exp-search-qfb-unreplied", tabAbout3pane.document);//.then(elm => 
              //             console.log("got elem?", elem);
              defineFilterNotReplied(tabAbout3pane);
            };
            //           console.log("expsearchtools init done");
            //ExpressionSearchChrome.loadInto3paneTab(domWindow);
            // ExpressionSearchChrome.Load(wnd3pn);

          },


          tabInd: 0,

          /*
                    saveAsVirtualFolder: function() {
                      var searchFolderURIs = gCurrentFolder.URI;
                    
                      var searchSubfolders = document.getElementById(
                        "checkSearchSubFolders"
                      ).checked;
                      if (
                        gCurrentFolder &&
                        (searchSubfolders || gCurrentFolder.isServer || gCurrentFolder.noSelect)
                      ) {
                        var subFolderURIs = AddSubFoldersToURI(gCurrentFolder);
                        if (subFolderURIs.length > 0) {
                          searchFolderURIs += "|" + subFolderURIs;
                        }
                      }
                    
                      var searchOnline = document.getElementById("checkSearchOnline");
                      var doOnlineSearch = searchOnline.checked && !searchOnline.disabled;
                    
                      window.openDialog(
                        "chrome://messenger/content/virtualFolderProperties.xhtml",
                        "",
                        "chrome,titlebar,modal,centerscreen,resizable=yes",
                        {
                          folder: window.arguments[0].folder,
                          searchTerms: getSearchTerms(),
                          searchFolderURIs,
                          searchOnline: doOnlineSearch,
                        }
                      );
                    },
          */


          changeToInp: function (el) {
            let realWin = el.documentGlobal ? el.documentGlobal :
              el.ownerGlobal;

            var inp = realWin.document.createElement('input');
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


          searchLoadFctn: async function (event, DOMId) {
            DOMId.contentWindow.gCurrentFolder = this.selectedFolder;
            //            console.log("searchopen", event, DOMId, DOMId.contentWindow, this.selectedFolder);
            //            console.log("searchopen2", DOMId.contentWindow.document, this.selectedFolder);
            DOMId.contentWindow.gCurrentFolder = this.selectedFolder;
            await new Promise(resolve => DOMId.contentWindow.setTimeout(resolve, 200));
            DOMId.contentWindow.initializeSearchWindowWidgets();
            await new Promise(resolve => DOMId.contentWindow.setTimeout(resolve, 400));
            DOMId.contentWindow.updateSearchFolderPicker(this.selectedFolder);
            DOMId.contentWindow.gCurrentFolder = this.selectedFolder;
            let mail3Pane = Services.wm.getMostRecentWindow("mail:3pane");
            let tabmail = mail3Pane.document.getElementById("tabmail");
            let tabTitle = '\u{2315}' + " " + this.selectedFolder.prettyName;
            //            console.log("tabTitle: ", tabTitle);
            //            console.log("currenttabinfo", tabmail.currentTabInfo);
            //            tabmail.currentTabInfo.title = tabTitle;
            //            tabmail.setTabTitle(tabmail.currentTabInfo);
            DOMId.contentWindow.document.title = tabTitle;

            //bring back input field for new searchTerms
            let termList = DOMId.contentWindow.document.querySelector("#searchTermList")
            // Options for the observer (which mutations to observe)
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
            let observer = new DOMId.contentWindow.MutationObserver(callback);

            // Start observing the target node for configured mutations
            observer.observe(termList, config);









            let saveVirtFold = DOMId.contentWindow.document.getElementById("saveAsVFButton");
            //            console.log("btn", saveVirtFold);
            //           saveVirtFold.disabled = true;
            //           DOMId.contentWindow.arguments = [];
            //            DOMId.contentWindow.arguments[0] = this.selectedFolder;
            //            console.log("btn2",   DOMId.contentWindow, saveVirtFold);

          },

          selectedFolder: null,

          openSearchInTab: async function (accountId, folderPath) {
            //            console.log("Search in tab", accountId, folderPath);
            this.selectedFolder = context.extension.folderManager.get(accountId, folderPath);
            //            console.log("Search in tab2", accountId, folderPath, this.selectedFolder);
            let mail3Pane = Services.wm.getMostRecentWindow("mail:3pane");
            let searchPPTab = mail3Pane.document.getElementById('tabmail').openTab(
              'contentTab',
              {
                url: 'chrome://messenger/content/SearchDialog.xhtml?ind=' + this.tabInd.toString(), linkHandler: null,
                onLoad: this.searchLoadFctn.bind(this)
              }
            );

            //            console.log("saerchtab", searchPPTab);


            this.tabInd++;
          },

          addCalendarSearch: async function (tabId) {
            //            console.log("addCalendarSearch");
            let tabObject = context.extension.tabManager.get(tabId);
            let realTab = tabObject.nativeTab;
            //                        console.log("addCalendarSearch", tabObject, realTab);
            let tabAbout3pane = realTab.tabNode.documentGlobal ? realTab.tabNode.documentGlobal :
              realTab.tabNode.ownerGlobal;//ownerDocument;//ownerGlobal;//chromeBrowser.contentWindow;
            //           let ufView = tabAbout3pane.getUnifinderView();
            //            tabAbout3pane.updateUnifinderFilterText = () => { console.log("test") };
            //            ExpressionSearchChrome.LoadTab(tabAbout3pane);//(wnd3pn);
            let calSearch = tabAbout3pane.document.getElementById("exp-search-calendar-search");
            //           let calSearch = tabAbout3pane.getElementById("exp-search-calendar-search");
            //           console.log("tabLoad", tabId, exprNoReply, realTab, tabAbout3pane);
            if (!calSearch) {
              //             console.log("initNoReplButtFilt");
              init_calSearch(tabAbout3pane);
              //              await wait(400, tabAbout3pane);
              //              let elem = await waitForElement("#exp-search-qfb-unreplied", tabAbout3pane.document);//.then(elm => 
              //             console.log("got elem?", elem);
              //     defineFilterNotReplied(tabAbout3pane);
            };
          },


          addTaskSearch: async function (tabId) {
            //            console.log("addCalendarSearch");
            let tabObject = context.extension.tabManager.get(tabId);
            let realTab = tabObject.nativeTab;
            //            console.log("addCalendarSearch", tabObject, realTab);
            //            let tabAbout3pane = realTab.tabNode.ownerGlobal;//chromeBrowser.contentWindow;
            let tabAbout3pane = realTab.tabNode.documentGlobal ? realTab.tabNode.documentGlobal :
              realTab.tabNode.ownerGlobal;//ownerDocument;//ownerGlobal;//chromeBrowser.contentWindow;
            //           let ufView = tabAbout3pane.getUnifinderView();
            //            tabAbout3pane.updateUnifinderFilterText = () => { console.log("test") };
            //            ExpressionSearchChrome.LoadTab(tabAbout3pane);//(wnd3pn);
            let taskSearch = tabAbout3pane.document.getElementById("exp-search-task-search");
            let tTree = tabAbout3pane.document.getElementById("calendar-task-tree");
            //            console.log("tabLoad", tabId, realTab, tabAbout3pane, tTree);
            //           tTree.mFilter.mFilterText = "wr";
            if (!taskSearch) {
              //             console.log("initNoReplButtFilt");
              init_taskSearch(tabAbout3pane);
              tTree.mFilter.oldTextFilter = tTree.mFilter.textFilter;
              tTree.mFilter.textFilter = taskTextFilter;
              //              await wait(400, tabAbout3pane);
              //              let elem = await waitForElement("#exp-search-qfb-unreplied", tabAbout3pane.document);//.then(elm => 
              //             console.log("got elem?", elem);
              //     defineFilterNotReplied(tabAbout3pane);
            };
          },


        },
      };
    }
  };

  // Export the api by assigning in to the exports parameter of the anonymous
  // closure function, which is the global this.
  exports.ExpressionSearchTools = ExpressionSearchTools;

})(this)
