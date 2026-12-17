/*
  -- The score list is basically a tally of everything the robot has done inside of the match.

  -- The score list should be able to be computed based on the action list, but for performance reasons
  nine times out of ten it'll be a better idea to *not* do that.

  -- Actions are how the app interacts with the score list -- basically, an action can do three things:

  -- For NUMERIC entries only: add (+) or subtract (-) a certain amount, in which case the Action data should be
  [scoreListID, operation, value]

  -- or for *any* entry, but most likely things like an endgame climb, there is also the "Set" operation,
  which 'sets' the new value of the entry to a certain value (doesn't have to be a number), in which case the
  data should look like:
  Add/Subtract object:
  {
    ScoreListID = value,
    Operation = value,
    Value = value,
    Selected = boolean,
  }

  Set object:
  {
    ScoreListID = value,
    Operation = value,
    OldValue = value,
    Value = value,
    Selected = boolean
  }
*/

var scoreList = {
  "Example": 0,
  "Example_Auto": 0
};

const SCORE_LIST_TEMPLATE = structuredClone(scoreList);

function construct_basic_action(text) {
  return [[text]]
}

const ACTION_FORMATTING = {
  "Example": {
    "+": [['Added {0} Example'], [' (T)', 'color: green; font-weight: bold']],
    "-": [['Subtracted {0} Example'], [' (T)', 'color: green; font-weight: bold']],
  },
  "Example_Auto": {
    "+": [['Added {0} Example'], [' (A)', 'color: orange; font-weight: bold']],
    "-": [['Subtracted {0} Example'], [' (A)', 'color: orange; font-weight: bold']],
  },
}

const SCORE_WEIGHT = { // how much score is assigned to each entry in scoreList
  "Example": 1,
  "Example_Auto": 1,
}

const TERMINAL_ELEMENT_NAME = "teamLog1"
const SCORE_ELEMENT_NAME = "teamLog2"

var actionList = [];

var extraData = []; //['teamNum', 'matchNum', 'scout', 'comment', 'alliance pick']

// javascript doesn't have a string.format and I realized that a little too late

function formatString(template, ...args) {
  return template.replace(/{(\d+)}/g, (match, number) => {
    return typeof args[number] !== 'undefined' ? args[number] : match;
  });
}

// Completes a numeric action (add or subtract from an entry in the score list)
function numericAction(scoreListID, operation, value) {
  // let actionData = [scoreListID, operation, value];
  let actionData = {
    "ScoreListID": scoreListID,
    "Operation": operation,
    "Value": value,
    "Selected": false,
  };

  actionList.push(actionData);
  processAction(actionData);
  addActionToTerminal(actionData);
}

// Completes a numeric action (add or subtract from an entry in the score list)
function set(scoreListID, value) {
  // let actionData = [scoreListID, "Set", value, scoreList[scoreListID]];
  let actionData = {
    "ScoreListID": scoreListID,
    "Operation": "Set",
    "OldValue": scoreList[scoreListID],
    "Value": value,
  }

  actionList.push(actionData);
  processAction(actionData);
  addActionToTerminal(actionData);
}

// Recalculates the entire score list in case something went wrong or we undoed an action from a long time ago.
function recalculateScoreList() {
  scoreList = structuredClone(SCORE_LIST_TEMPLATE);

  for (let i = 0; i < actionList.length; i++) {
    processAction(actionList[i]);
  }

  updateScoreElement();
}

function calculateScore() {
  let localScore = 0;

  for (const [key, value] of Object.entries(scoreList)) {
    if (key in SCORE_WEIGHT) {
      localScore += value * SCORE_WEIGHT[key];
    }
  }

  return localScore;
}

function updateScoreElement() {
  document.getElementById("teamLog2").value = calculateScore();
}

function processAction(actionData) {
  let scoreListID = actionData.ScoreListID;
  let operation = actionData.Operation;
  let newVal = actionData.Value;

  if (operation != "Set") {
    if (operation === "+") {
      scoreList[scoreListID] += newVal;
    } else if (operation === "-") {
      scoreList[scoreListID] += newVal;
    } else {
      console.log("Invalid action: ", scoreListID, operation, newVal);
    }
  } else {
    scoreList[scoreListID] = newVal;
  }

  updateScoreElement();
}

// Undo the last action. Also allows you to undo actions from a long time ago and recalculate score list with that in mind
// todo make this smarter (make everything not just Set actions use oldValue (actiondata[3]) or just get rid of it)

function reverseAction(actionData) {
  let operation = actionData.Operation;

  if (operation != "Set") {
    actionData.Value *= -1;
    processAction(actionData);
  } else {
    if (position === actionList.length - 1 || position === null) { // if removing from the end of the action list
      let oldData = actionData.OldValue;
      let scoreListID = actionData.ScoreListID;

      scoreList[scoreListID] = oldData;
    } else {
      recalculateScoreList();
    }
  }
}

function undoAction(position) {
  if (actionList.length === 0) {
    return false
  }


  let actionData;

  if (position) {
    actionData = actionList[position]
    actionList = actionList.splice(position, 1);

    console.log(actionData, "TAKING FROM POSITION !!! " + position)
  } else {
    actionData = actionList.pop();
  }

  reverseAction(actionData);

  reprocessTerminal();
}

function undoSelectedActions() { // this is horrible, and Actions have so much data attached to them they should
  // probably just be objects at this point. I don't want to do that right now though : (
  for (let i = 0; i < actionList.length; i++) {
    let action = actionList[i];

    if (action.Selected === true) {
      reverseAction(action);
      actionList[i] = null;
    }
  }

  actionList = actionList.filter(item => item != null);
  console.log(actionList);

  reprocessTerminal();
}

function clearSelection() {
  for (let i = 0; i < actionList.length; i++) {
    let action = actionList[i];

    if (action.Selected === true) {
      action.Selected = false;
    }
  }
}

// If an action has no formatting, just give it a default line
function concatenateActionDefaultLine(action) {
  if (action[1] == "+") {
    return [["Added " + action.Value + " to " + action.ScoreListID]]
  } else {
    return [["Subtracted " + action.Value + " from " + action.ScoreListID]]
  }
}

/* 
Take an action and add it to the terminal, assuming the rest of the terminal is still good.
The latter two parameters are mainly for reprocessTerminal() below.
*/
function addActionToTerminal(action) {
  let modifiedEntry = action.ScoreListID;
  let operation = action.Operation;
  let newValue = action.Value;

  if (operation != "Set") {
    if (modifiedEntry in ACTION_FORMATTING) {
      if (operation in ACTION_FORMATTING[modifiedEntry]) {
        let text = ACTION_FORMATTING[modifiedEntry][operation].slice();

        for (let segment of text) {
          let formattedString = formatString(segment[0], newValue);
          segment[0] = formattedString;
        }

        createTerminalLine(text, action);
      } else {
        createTerminalLine(concatenateActionDefaultLine(action), action);
      }
    } else {
      createTerminalLine(concatenateActionDefaultLine(action), action);
    }
  } else {
    createTerminalLine([["Set " + modifiedEntry + " to " + newValue + "\n"]], action)
  }
}

// Erase the terminal and reconstruct the terminal from the whole action list in case something went wrong.
function reprocessTerminal() {
  clearTerminal();

  for (let i = 0; i < actionList.length; i++) {
    addActionToTerminal(actionList[i]);
  }
}

function createTerminalLine(text, action) {
  let terminal = document.getElementById(TERMINAL_ELEMENT_NAME);
  let newLine = document.createElement('div');
  newLine.style.userSelect = 'none';
  newLine.style.width = '100%'

  for (let segment of text) {
    let newSegment = document.createElement('span');
    newSegment.textContent = segment[0];

    if (segment.length > 1) {
      newSegment.style = segment[1]
    }

    newSegment.style.userSelect = 'none';

    newLine.appendChild(newSegment);
  }

  let changed = false;
  let selected = false;
  let mouse_moved = false

  newLine.addEventListener("pointermove", (event) => {
    if (changed || event.pressure == 0) {
      return;
    }

    mouse_moved = true;

    if (!selected) {
      newLine.style.backgroundColor = "DarkSeaGreen";
      changed = true
    } else {
      newLine.style.backgroundColor = "";
      changed = true
    }

    selected = !selected
    action.Selected = selected
  });

  newLine.addEventListener("pointerdown", (event) => {
    if (changed) {
      return;
    }

    if (!selected) {
      newLine.style.backgroundColor = "DarkSeaGreen";
      changed = true;
    } else {
      newLine.style.backgroundColor = "";
      changed = true;
    }

    selected = !selected
    action.Selected = selected
  });

  newLine.addEventListener("pointerup", (event) => {
    changed = false;
    mouse_moved = false;
  });

  newLine.addEventListener("pointerleave", (event) => {
    changed = false;
  });

  terminal.appendChild(newLine);
}



function clearTerminal() {
  let terminal = document.getElementById(TERMINAL_ELEMENT_NAME);

  terminal.replaceChildren();
  clearSelection();
}

// Todo : Make the website work :D this will Surely be Fun and Epic
// most code after this point has not been significantly changed from the original app

function GO(iPadID, matchsaver, scoutsaver) {
  getBoxData();

  var allClear = true;
  var team = document.getElementById("teamNum");
  var match = document.getElementById("matchNum");
  var scout = document.getElementById("scout");

  if (extraData[0] === "" || extraData[1] === "" || extraData[2] === "") {
    if (extraData[0] === "") {
      team.style.border = "5px solid red";
    }
    if (extraData[1] === "") {
      match.style.border = "5px solid red";
    }
    if (extraData[2] === "") {
      scout.style.border = "5px solid red";
    }
    allClear = false;
  }

  localStorage.setItem("iPadId", iPadID);
  sessionStorage.setItem("scoutInitials", scoutsaver);
  sessionStorage.setItem("matchNum", matchsaver);

  // actionList[0] = extraData[4];
  saveData();
  if (allClear) {
    window.location.href = "./" + "auton" + ".html";
  }
}

function getBoxData() {
  extraData[0] = document.getElementById('teamNum').value;
  extraData[1] = document.getElementById('matchNum').value;
  extraData[2] = document.getElementById('scout').value;
  saveData();
}

function saveData() {
  sessionStorage.setItem("scoreList", JSON.stringify(scoreList));
  sessionStorage.setItem("actionList", JSON.stringify(actionList));
  sessionStorage.setItem("extraData", JSON.stringify(extraData));
}

function getData() {
  actionList = JSON.parse(sessionStorage.getItem("actionList"));
  extraData = JSON.parse(sessionStorage.getItem("extraData"));
  scoreList = JSON.parse(sessionStorage.getItem("scoreList"));

  console.log(actionList, extraData, scoreList)

  reprocessTerminal();
}

function loadPage() {
  getData();
  displayBoxData();
  // document.getElementById("teamLog2").value = score;
}

function displayBoxData() {
  console.log("EXTRA DATA IS   ", extraData, "!!!!!!!!")

  if (extraData[0] !== undefined) {
    document.getElementById('teamNumberBox').value = extraData[0];
  }
  if (extraData[1] !== undefined) {
    document.getElementById('matchNumberBox').value = extraData[1];
  }
  if (extraData[3] !== undefined) {
    document.getElementById('coment').value = extraData[3];
  }

  updateScoreElement();
}

function commentEdit(comment) {
  extraData[3] = comment;
  saveData();
}

function pullIPadID() {
  document.getElementById("iPadIDarea").value = localStorage.getItem("iPadId");
  savescout = sessionStorage.getItem("scoutInitials");
  if (sessionStorage.getItem('matchNumber') !== null) {
    incmatchnumber = sessionStorage.getItem('matchNumber');
  }
  document.getElementById("matchNum").value = incmatchnumber;
  document.getElementById("scout").value = savescout;
}

function setTeam(matchnumb, ipadID) {
  if (sessionStorage.getItem('matchNumber') !== null) {
    matchnum = sessionStorage.getItem('matchNumber');
  }

  matchnum = parseInt(matchnumb);

  if (ipadID == 1) {
    document.getElementById("teamNum").value = blue1[matchnum - 1];
  }
  else if (ipadID == 2) {
    document.getElementById("teamNum").value = blue2[matchnum - 1];
  }
  else if (ipadID == 3) {
    document.getElementById("teamNum").value = blue3[matchnum - 1];
  }
  else if (ipadID == 4) {
    document.getElementById("teamNum").value = red1[matchnum - 1];
  }
  else if (ipadID == 5) {
    document.getElementById("teamNum").value = red2[matchnum - 1];
  }
  else if (ipadID == 6) {
    document.getElementById("teamNum").value = red3[matchnum - 1];
  }
}

function load(windowLocation) {
  saveData()
  window.location.href = `./${windowLocation}.html`;
}

var zoom = false;

function qrZoom() {
  let qr = document.getElementById('qrArea');
  if (zoom) {
    qr.style.transform = "scale(1, 1)";
    zoom = false;
    qr.style.backgroundColor = "rgba(0, 0, 0, 0.5)";
    return;
  }
  if (!zoom) {
    qr.style.transform = "scale(1.25, 1.25)";
    qr.style.backgroundColor = "white";
    zoom = true;
    return;
  }
}

function toQuotes() {
  document.getElementById("yesButton").style.transform = "scale(1.2, 1.2)";
  document.getElementById('changeStyle').innerHTML = "";
  extraData[1] = parseInt(extraData[1])
  sessionStorage.setItem('matchNumber', extraData[1] + 1);
  let takeout = getQuote();
  let quote = takeout[0];
  let author = takeout[1];

  document.getElementById('body').innerHTML = '<div class="quoteDiv" id="insertQuote"></div>';
  let insertQuote = document.getElementById('insertQuote');
  let repeat = quote.length;
  for (let i = 0; i < repeat; i++) {

    setTimeout(() => {
      insertQuote.innerHTML += quote[i];
    }, 15 * i);

  }
  setTimeout(() => {
    insertQuote.innerHTML += "<br><br><strong>" + author + "</strong>";
    insertQuote.innerHTML += "<button onclick='window.location.href = `./index.html`' class='continuieButton' id='contineButton'>Continue</button>";
    var compressedList = Array()

    for (const [key, value] of Object.entries(scoreList)) {
      compressedList.push(value)
    }
  }, 20 * repeat);
}

var regenOpen = false;

function reset(action) {
  let resetQr = document.getElementById('resetQr');
  let qrHtml = '<div class="qr-holder" id="qrArea"  onclick="qrZoom()" style="opacity:0;transform:scale(1.1, 1.1) rotate(3deg)"> \n </div>';
  let resetHTML = '<div class="reset-pop-up" id="resetPopUp" style="opacity:0;transform:scale(0.9, 0.9) rotate(-3deg)"> \n <div class="reset-pop-up-top"> \n <h2>Do You Really Want To Reset?</h2> \n </div> \n <div class="reset-pop-up-bottom"> \n <button class="reset-pop-up-button color1" onclick="toQuotes()" id="yesButton">Yes</button> \n<button class="reset-pop-up-button color2" onclick="reset(\'no\')" id="noButton">No</button> \n </div> \n </div>';
  if (regenOpen) {
    regenQR();
  }
  if (action == 'reset') {
    resetMenuVisible = true;
    let qrArea = document.getElementById('qrArea');
    qrArea.style.transition = 'transform 0.4s ease-out, opacity 0.25s ease-out';
    qrArea.style.opacity = 0;
    qrArea.style.transform = 'scale(1.1, 1.1) rotate(3deg)';
    setTimeout(() => {
      resetQr.innerHTML = "";
      resetQr.innerHTML = resetHTML;
    }, 260);
    setTimeout(() => {
      document.getElementById("resetPopUp").style.removeProperty("opacity");
      document.getElementById("resetPopUp").style.removeProperty("transform");
    }, 300);
  }
  if (action == 'no') {
    resetMenuVisible = false;
    let resetPopUp = document.getElementById("resetPopUp");
    resetPopUp.style.opacity = 0;
    resetPopUp.style.transform = 'scale(0.9, 0.9) rotate(-3deg)';
    setTimeout(() => {
      resetQr.innerHTML = "";
      resetQr.innerHTML = qrHtml;
      initQRCode();
    }, 260);
    setTimeout(() => {
      document.getElementById("qrArea").style.removeProperty("opacity");
      document.getElementById("qrArea").style.removeProperty("transform");
    }, 300);
  }
}