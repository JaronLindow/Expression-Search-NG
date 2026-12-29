export var noPastSearches = 12;

export function translateURL(url, anchor) {
  if (typeof (anchor) == 'undefined') anchor = '';

  // Skip translation if a absolute path is given.
  let rv = url.startsWith("/")
    ? null
    : browser.i18n.getMessage(url);

  return rv
    ? rv + anchor
    : url + anchor;
}

export async function wait(t) {
  //	let t = 5000;
  await new Promise(resolve => window.setTimeout(resolve, t));
}

export async function GetSearchStringArray() {
  let searches = await messenger.storage.local.get("pastSearches");
  //  console.log("parse", searches);
  let pastSearches = [];
  if (searches.pastSearches?.length) pastSearches = JSON.parse(searches.pastSearches);
  return pastSearches;
};

//similiar to  https://stackoverflow.com/questions/14193022/working-with-array-in-local-storage
export async function updateSearchStringArray(search) {
  if (search === '') {
    return;
  }

  let pastSearches = await GetSearchStringArray();
  // Check if the value exists in the array,
  // returns -1 if the array does not contain the value
  if (pastSearches.indexOf(search) == -1) {
    // If not, put it first and...
    pastSearches.unshift(search);
    //  ...pop one at the end if array is too big
    if (pastSearches.length > noPastSearches) {
      pastSearches.length = noPastSearches;
    }

    // Adding the search to the storage
    let srchJSON = JSON.stringify(pastSearches);
    await messenger.storage.local.set({ "pastSearches": srchJSON });
  }

}