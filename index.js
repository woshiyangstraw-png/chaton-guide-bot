// index.js
// Chaton Guide Bot v2 (Google Sheet + Apps Script)

const TelegramBot = require("node-telegram-bot-api")

// ===== 兼容 Node < 18：没有全局 fetch 的话，用 node-fetch 补上 =====
if (typeof fetch === "undefined") {
  global.fetch = (...args) =>
    import("node-fetch").then(({ default: f }) => f(...args))
}

// ====== 从环境变量读配置（Railway / 本地都能用） ======
const TOKEN = process.env.BOT_TOKEN
const SCRIPT_BASE_URL = process.env.SCRIPT_BASE_URL

if (!TOKEN) {
  console.error("❌ Missing BOT_TOKEN env var")
  process.exit(1)
}
if (!SCRIPT_BASE_URL) {
  console.error("❌ Missing SCRIPT_BASE_URL env var")
  process.exit(1)
}

// 测试 / 调试时可以 console 一下
console.log("✅ Bot starting with SCRIPT_BASE_URL =", SCRIPT_BASE_URL)

// 测试页面：同一个 URL，只是多 ?tg_id=
const TEST_URL_BASE = SCRIPT_BASE_URL
const API_URL_BASE = SCRIPT_BASE_URL

// ===== 你自己的配置 =====
const STUDY_FILES = [
  "https://docs.google.com/spreadsheets/d/18pPkRiOsUvm1PePVYtoiXTyexIsTq_Ix2lZzEiGkZWw/edit?gid=0#gid=0",
  "https://docs.google.com/document/d/1LJLNIb8LS_thyBkPP_QbG7j9otM3onaR/edit?usp=sharing&ouid=110692133774902111973&rtpof=true&sd=true",
  "https://docs.google.com/spreadsheets/d/1hvmVz-5b46kKYA7SppcXmY9XlDOH2idYKnUn8VdFJ44/edit?usp=sharing",
]

const ADMIN_USERNAME = "@maybe6418"

// 给 chatter 看见的 shift 文案（简短版，实际含义：LA time）
const SHIFT_OPTIONS = [
  "7:00-15:00",
  "15:00-23:00",
  "19:00-3:00",
  "11:00-19:00",
  "3:00-11:00",
]

// 按钮文案
const BTN_APPLY = "I want to apply"
const BTN_HAVE_ACCOUNT = "I already have an account"
const BTN_BACK = "⬅ Back to main menu"

const BTN_READY = "I’m ready to study & take the test"
const BTN_READY_ALT = "I'm ready to study & take the test"
const BTN_STUDIED = "I have studied the files"
const BTN_CHECK_RESULT = "Check my test result"
const BTN_GET_ACCOUNT = "Get my work account"

// ===== 初始化 bot =====
const bot = new TelegramBot(TOKEN, { polling: true })

// 简单状态机（放内存）
const userState = {}

function setState(chatId, step, extraData = {}) {
  userState[chatId] = {
    step,
    data: {
      ...(userState[chatId]?.data || {}),
      ...extraData,
    },
  }
}

function getState(chatId) {
  return userState[chatId] || { step: "MAIN_MENU", data: {} }
}

// ===== Apps Script API 调用 =====
async function callApi(params) {
  const qs = new URLSearchParams(params).toString()
  const url = `${API_URL_BASE}?${qs}`

  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const data = await res.json()
  return data
}

// ===== 主菜单 =====
function sendMainMenu(chatId) {
  setState(chatId, "MAIN_MENU")
  bot.sendMessage(
    chatId,
    "Hi, I’m Chaton Guide Bot 👋\n\nWhat do you want to do?",
    {
      reply_markup: {
        keyboard: [
          [{ text: BTN_APPLY }],
          [{ text: BTN_HAVE_ACCOUNT }],
          [{ text: BTN_CHECK_RESULT }],
          [{ text: BTN_GET_ACCOUNT }],
        ],
        resize_keyboard: true,
      },
    }
  )
}

// ===== “我来应聘” =====
function sendApplyWelcome(chatId) {
  const message =
    "Welcome to Chaton 🎉\n\n" +
    "Here is the process:\n" +
    "1️⃣ Study the training files carefully.\n" +
    "2️⃣ Take the test (objective + written).\n" +
    "3️⃣ If you pass, you will get a work account.\n\n" +
    "Click the button below when you are ready to see the study files and test rules."

  bot.sendMessage(chatId, message, {
    reply_markup: {
      keyboard: [
        [{ text: BTN_READY }],
        [{ text: BTN_BACK }],
      ],
      resize_keyboard: true,
    },
  })

  setState(chatId, "APPLY_WELCOME")
}

// ===== “我已经有账号了” =====
function sendAlreadyHaveAccount(chatId) {
  const message =
    "FAQ for chatters with an account will be added here soon.\n\n" +
    "For now, if you have any urgent questions, please contact admin: " +
    ADMIN_USERNAME

  bot.sendMessage(chatId, message, {
    reply_markup: {
      keyboard: [[{ text: BTN_BACK }]],
      resize_keyboard: true,
    },
  })

  setState(chatId, "ALREADY_ACCOUNT")
}

// ===== 学习资料 + 作弊规则 =====
function sendStudyFiles(chatId) {
  const filesText = STUDY_FILES.map((url, idx) => `${idx + 1}. ${url}`).join("\n")

  const message =
    "Before you take the test, you MUST study these files carefully:\n\n" +
    filesText +
    "\n\nSome test questions will come from these files.\n\n" +
    "⚠️ IMPORTANT RULES:\n" +
    "- During the test, do NOT switch screens to check the files.\n" +
    "- If we find cheating, you will be banned from testing for 7 days.\n\n" +
    "When you have finished studying, click the button below."

  bot.sendMessage(chatId, message, {
    reply_markup: {
      keyboard: [
        [{ text: BTN_STUDIED }],
        [{ text: BTN_BACK }],
      ],
      resize_keyboard: true,
    },
  })

  setState(chatId, "APPLY_STUDY")
}

// ===== 开始收集基本信息（收起按钮，只让打字） =====
function startCollectInfo(chatId, msg) {
  bot.sendMessage(
    chatId,
    "Great. Before we send you the test link, we need your basic info.\n\n" +
      "First, what is your full name?",
    {
      reply_markup: { remove_keyboard: true },
    }
  )

  setState(chatId, "APPLY_INFO_NAME", {
    telegramId: msg.from.id,
    telegramName: `${msg.from.first_name || ""} ${msg.from.last_name || ""}`.trim(),
  })
}

// 1. full name
function handleName(chatId, text) {
  if (!text) {
    bot.sendMessage(chatId, "Please type your full name.")
    return
  }

  setState(chatId, "APPLY_INFO_EMAIL", { name: text })

  bot.sendMessage(
    chatId,
    "Got it.\nNow please send your email address (we may use it for records or future contact).",
    { reply_markup: { remove_keyboard: true } }
  )
}

// 2. email
function handleEmail(chatId, text) {
  if (!text) {
    bot.sendMessage(chatId, "Please type your email address.")
    return
  }

  if (!text.includes("@")) {
    bot.sendMessage(chatId, "This doesn’t look like a valid email. Please check and send again.")
    return
  }

  setState(chatId, "APPLY_INFO_TG", { email: text })

  bot.sendMessage(
    chatId,
    "Thanks.\nNow please send your Telegram username (without @).\n" +
      "If you don’t have one, go to Telegram settings and create a username first.",
    { reply_markup: { remove_keyboard: true } }
  )
}

// 3. Telegram username
function handleTelegramUsername(chatId, text) {
  if (!text) {
    bot.sendMessage(chatId, "Please type your Telegram username (without @).")
    return
  }

  const username = text.replace("@", "").trim()
  if (!username) {
    bot.sendMessage(chatId, "Please type a valid username.")
    return
  }

  setState(chatId, "APPLY_INFO_REFERRER", { telegramUsername: username })

  bot.sendMessage(
    chatId,
    "Who referred you to join Chaton?\n" +
      "Please type *their name* so we can calculate HR commission.",
    { parse_mode: "Markdown", reply_markup: { remove_keyboard: true } }
  )
}

// 3.5 referrer（引荐人名字）
function handleReferrer(chatId, text) {
  const ref = (text || "").trim()
  // 可以允许空，但建议给一点提示
  if (!ref) {
    bot.sendMessage(
      chatId,
      "If nobody referred you, you can type \"None\".\nOtherwise, please type their name."
    )
    return
  }

  setState(chatId, "APPLY_INFO_SHIFT", { referrer: ref })

  const keyboardRow = SHIFT_OPTIONS.map((s) => ({ text: s }))

  bot.sendMessage(
    chatId,
    "Which work shift do you prefer?\n\n" +
      "*All shifts below are shown in LA time (UTC-8).* " +
      "Please convert to *your local time* first, then choose the best one.",
    {
      parse_mode: "Markdown",
      reply_markup: {
        keyboard: [keyboardRow, [{ text: BTN_BACK }]],
        resize_keyboard: true,
      },
    }
  )
}

// 4. 选择 shift + 调用 register + 发测试链接
async function handleShift(chatId, text) {
  if (!SHIFT_OPTIONS.includes(text)) {
    bot.sendMessage(chatId, "Please choose a shift using the buttons.")
    return
  }

  const state = getState(chatId)
  const data = state.data || {}

  const tgId = String(data.telegramId || chatId)

  try {
    await callApi({
      action: "register",
      tg_id: tgId,
      full_name: data.name || "",
      email: data.email || "",
      tg_username: data.telegramUsername || "",
      shift_pref: text,
      referrer: data.referrer || "", // Apps Script 那边可以选择是否存这个字段
    })
  } catch (err) {
    console.error("register error:", err)
    bot.sendMessage(
      chatId,
      "We had an issue saving your info. Please contact admin: " + ADMIN_USERNAME
    )
    return
  }

  const testUrl = `${TEST_URL_BASE}?tg_id=${encodeURIComponent(tgId)}`

  const msgText =
    "Perfect. Your info has been saved.\n\n" +
    "Here is your test link:\n" +
    testUrl +
    "\n\nTEST RULES (system logic is on the website):\n" +
    "- The test has 2 parts: objective (multiple choice) + written.\n" +
    "- You must pass the objective part to enter the written part.\n" +
    "- Objective part: max 3 attempts within 7 days.\n" +
    "- Written part: max 3 attempts. If you fail, you only retake the written part.\n" +
    "- If all attempts are used, you must wait 7 days to try again.\n\n" +
    "After you finish the test, you can use /result or tap “Check my test result”.\n" +
    "Please wait up to 24 hours for manual review.\n\n" +
    "If you have any issues, please contact: " +
    ADMIN_USERNAME

  bot.sendMessage(chatId, msgText, {
    reply_markup: {
      keyboard: [
        [{ text: BTN_CHECK_RESULT }],
        [{ text: BTN_BACK }],
      ],
      resize_keyboard: true,
    },
  })

  setState(chatId, "AFTER_TEST_LINK_SENT")
}

// ===== /start =====
bot.onText(/\/start/, (msg) => {
  const chatId = msg.chat.id
  sendMainMenu(chatId)
})

// ===== /result：查成绩 =====
bot.onText(/\/result/, async (msg) => {
  const chatId = msg.chat.id
  const tgId = String(msg.from.id)
  await handleCheckResult(chatId, tgId)
})

// ===== /account：拿账号 =====
bot.onText(/\/account/, async (msg) => {
  const chatId = msg.chat.id
  const tgId = String(msg.from.id)
  await handleGetAccount(chatId, tgId)
})

// ===== 处理 /account =====
async function handleGetAccount(chatId, tgId) {
  try {
    const data = await callApi({
      action: "account",
      tg_id: tgId,
    })

    if (!data || !data.ok) {
      await bot.sendMessage(
        chatId,
        "Sorry, I can’t read your account info right now. Please try again later or contact admin."
      )
      return
    }

    const code = data.code

    if (code === "not_registered") {
      await bot.sendMessage(
        chatId,
        "I can’t find your registration.\nPlease go through the apply flow first (tap “I want to apply”).",
        {
          reply_markup: {
            keyboard: [[{ text: BTN_BACK }]],
            resize_keyboard: true,
          },
        }
      )
      return
    }

    if (code === "not_passed") {
      await bot.sendMessage(
        chatId,
        "You haven’t passed the test yet.\nPlease use /result to check your test status first.",
        {
          reply_markup: {
            keyboard: [
              [{ text: BTN_CHECK_RESULT }],
              [{ text: BTN_BACK }],
            ],
            resize_keyboard: true,
          },
        }
      )
      return
    }

    if (code === "no_account_yet") {
      await bot.sendMessage(
        chatId,
        "You passed the test, but your work account is not assigned yet.\nPlease wait or contact admin: " +
          ADMIN_USERNAME,
        {
          reply_markup: {
            keyboard: [
              [{ text: BTN_CHECK_RESULT }],
              [{ text: BTN_BACK }],
            ],
            resize_keyboard: true,
          },
        }
      )
      return
    }

    if (code === "ok") {
      const u = data.account_username
      const p = data.account_password
      const shift = data.shift_pref || "(no shift set)"
      const group = data.workgroup_link || "(no group link found)"

      const txt =
        "Here is your work account 👇\n\n" +
        `Login ID: \`${u}\`\n` +
        `Password: \`${p}\`\n` +
        `Shift (LA time): ${shift}\n` +
        `Work group: ${group}\n\n` +
        "Please find the app download file in Instruction group, called Chaton 6.7.\n" +
        "Remember log in within 24 hours after receiving this account.\n" +
        "Work requirements:\n" +
        "- At least 4h online per day\n" +
        "- Reply to users within 2 minutes\n" +
        "- You only have 2 chances to work here. If you are removed this time, only 1 chance is left.\n\n" +
        "If you have any questions, contact: " +
        ADMIN_USERNAME

      // 发完账号 → 只保留“Back to main menu”
      await bot.sendMessage(chatId, txt, {
        parse_mode: "Markdown",
        reply_markup: {
          keyboard: [[{ text: BTN_BACK }]],
          resize_keyboard: true,
        },
      })
      return
    }

    await bot.sendMessage(
      chatId,
      "I got an unknown response when checking your account.\nPlease contact admin: " +
        ADMIN_USERNAME,
      {
        reply_markup: {
          keyboard: [[{ text: BTN_BACK }]],
          resize_keyboard: true,
        },
      }
    )
  } catch (e) {
    console.error("account error:", e)
    await bot.sendMessage(
      chatId,
      "Sorry, something went wrong when checking your account. Please try again later or contact admin.",
      {
        reply_markup: {
          keyboard: [[{ text: BTN_BACK }]],
          resize_keyboard: true,
        },
      }
    )
  }
}

// ===== 查成绩 handleCheckResult =====
async function handleCheckResult(chatId, tgId) {
  try {
    const data = await callApi({
      action: "status",
      tg_id: tgId,
    })

    if (!data || !data.ok) {
      await bot.sendMessage(
        chatId,
        "Sorry, I can’t read your result right now. Please try again later or contact admin.",
        {
          reply_markup: {
            keyboard: [[{ text: BTN_BACK }]],
            resize_keyboard: true,
          },
        }
      )
      return
    }

    const status = data.status
    const objBest = data.objectiveBest ?? 0
    const subjScore = data.subjectiveScore || "(not graded yet)"
    const objAttempts = data.attemptsObjective ?? 0
    const subjAttempts = data.attemptsSubjective ?? 0

    let text =
      `Your test status:\n\n` +
      `Objective best score: ${objBest}/10\n` +
      `Written grade: ${subjScore}\n` +
      `Objective attempts used: ${objAttempts}/${3}\n` +
      `Written attempts used: ${subjAttempts}/${3}\n\n`

    if (status === "not_registered") {
      text +=
        "Status: ❓ Not registered.\nI can't find your registration. Please go through the apply flow again."
    } else if (status === "pending") {
      text +=
        "Status: ⏳ Under review / still in progress.\nPlease wait up to 24 hours for manual review."
    } else if (status === "pass") {
      text +=
        "Status: ✅ PASSED.\n\n" +
        "Congrats! You passed the test.\n\n" +
        "Next step:\n" +
        "→ Use /account or tap “Get my work account” to receive your login & work group.\n\n" +
        "If something looks wrong, please contact admin:\n" +
        ADMIN_USERNAME
    } else if (status === "fail_locked") {
      text +=
        "Status: 🔒 LOCKED.\nYou have used all attempts.\nYou need to wait 7 days before taking the test again."
    } else if (status === "fail_can_retry") {
      text +=
        "Status: ❌ NOT PASSED YET, but you still have attempts.\nOpen the test link again and focus on improving your written answers."
    } else {
      text += "Status: unknown.\nPlease contact admin for help."
    }

    // 成绩页默认键盘：Check result / Get account / Back
    await bot.sendMessage(chatId, text, {
      reply_markup: {
        keyboard: [
          [{ text: BTN_CHECK_RESULT }],
          [{ text: BTN_GET_ACCOUNT }],
          [{ text: BTN_BACK }],
        ],
        resize_keyboard: true,
      },
    })
  } catch (e) {
    console.error("status error:", e)
    await bot.sendMessage(
      chatId,
      "Sorry, something went wrong when checking your result. Please try again later or contact admin.",
      {
        reply_markup: {
          keyboard: [[{ text: BTN_BACK }]],
          resize_keyboard: true,
        },
      }
    )
  }
}

// ===== 统一处理普通文本消息 =====
bot.on("message", async (msg) => {
  const chatId = msg.chat.id
  const text = (msg.text || "").trim()
  if (!text) return
  if (text.startsWith("/start") || text.startsWith("/result") || text.startsWith("/account"))
    return

  const state = getState(chatId)

  // 全局：返回主菜单
  if (text === BTN_BACK) {
    sendMainMenu(chatId)
    return
  }

  // 全局：点击 ready -> 发学习资料
  if (text === BTN_READY || text === BTN_READY_ALT) {
    sendStudyFiles(chatId)
    return
  }

  // 全局：点击“我已学完资料” -> 开始收集信息
  if (text === BTN_STUDIED) {
    startCollectInfo(chatId, msg)
    return
  }

  // 全局：点击“检查成绩”
  if (text === BTN_CHECK_RESULT) {
    const tgId = String(msg.from.id)
    await handleCheckResult(chatId, tgId)
    return
  }

  // 全局：点击“拿账号”
  if (text === BTN_GET_ACCOUNT) {
    const tgId = String(msg.from.id)
    await handleGetAccount(chatId, tgId)
    return
  }

  // 状态机
  switch (state.step) {
    case "MAIN_MENU":
      if (text === BTN_APPLY) {
        sendApplyWelcome(chatId)
      } else if (text === BTN_HAVE_ACCOUNT) {
        sendAlreadyHaveAccount(chatId)
      } else {
        sendMainMenu(chatId)
      }
      break

    case "APPLY_WELCOME":
      bot.sendMessage(
        chatId,
        "Please tap the button “I’m ready to study & take the test”."
      )
      break

    case "APPLY_STUDY":
      bot.sendMessage(
        chatId,
        "When you finish studying all files, please tap “I have studied the files”."
      )
      break

    case "APPLY_INFO_NAME":
      handleName(chatId, text)
      break

    case "APPLY_INFO_EMAIL":
      handleEmail(chatId, text)
      break

    case "APPLY_INFO_TG":
      handleTelegramUsername(chatId, text)
      break

    case "APPLY_INFO_REFERRER":
      handleReferrer(chatId, text)
      break

    case "APPLY_INFO_SHIFT":
      await handleShift(chatId, text)
      break

    case "ALREADY_ACCOUNT":
      bot.sendMessage(
        chatId,
        "If you already have an account and need help, please contact admin: " +
          ADMIN_USERNAME +
          "\n\nYou can also tap “⬅ Back to main menu”."
      )
      break

    case "AFTER_TEST_LINK_SENT":
      bot.sendMessage(
        chatId,
        "You already received the test link.\n\n" +
          "After finishing your test, please use /result or tap “Check my test result”.\n" +
          "If you have issues, contact: " +
          ADMIN_USERNAME
      )
      break

    default:
      sendMainMenu(chatId)
  }
})

console.log("🤖 Chaton Guide Bot v2 is running...")