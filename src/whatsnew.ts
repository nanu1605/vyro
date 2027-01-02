// What's new (1.5): each version's notes, newest first. The app shows them once after Clokrix was
// updated (src-tauri/src/whats_new.rs decides when); the phone app shows the ones marked
// `phone` after it changes, up to the open PC's version. Every version gets an entry before it
// is released (a test checks package.json's version has one).

/** One of the icons the dialogs draw (WhatsNew.svelte). */
export type NoteIcon = 'phone' | 'end' | 'power' | 'wake' | 'fan' | 'gauge' | 'gpu' | 'screen' | 'mic' | 'sparkles' | 'lighting' | 'wheel';

export interface NoteItem {
  icon: NoteIcon;
  title: string;
  text: string;
  /** Shown by the phone app too. */
  phone?: boolean;
}

export interface Release {
  version: string;
  items: NoteItem[];
}

export const NOTES: Release[] = [
  {
    version: '3.6.3',
    items: [
      {
        icon: 'sparkles',
        title: 'One change, one line, one Undo',
        text: 'Some extras in Bloatware run several Windows services. Stopping one put the same line in Changes Clokrix made once for each. It is one line now, and its Undo turns all of them back on. Lists you already have are tidied too.',
      },
    ],
  },
  {
    version: '3.6.2',
    items: [
      {
        icon: 'screen',
        title: 'The sensor screen’s date fits',
        text: 'On an upright display, a long date could run over the dial beside it. The date and the time now always keep to their own place, whatever the day and the language.',
      },
    ],
  },
  {
    version: '3.6.1',
    items: [
      {
        icon: 'sparkles',
        title: 'Clokrix Pro, month by month',
        text: 'Clokrix Pro can now be paid by the month as well as once for life. Cancel whenever you like, in Settings → Clokrix Pro: Pro stays on to the end of the month you paid for, and the top of the window counts down the days you have left.',
      },
    ],
  },
  {
    version: '3.6.0',
    items: [
      {
        icon: 'screen',
        title: 'Game clips',
        text: 'Something great just happened? Press Alt + F8 and the last 30 seconds of your game become a video, with its sound. Turn it on in Gaming, and choose how long clips are, how sharp, and the key. Your graphics card does the recording where it can, only the game’s window is recorded, and nothing leaves your PC. Watch, copy or delete your clips in Gaming.',
      },
    ],
  },
  {
    version: '3.5.0',
    items: [
      {
        icon: 'screen',
        title: 'A sensor screen',
        text: 'A small display in your case, or a second one, can now show your readings full screen: large dials, the time, and the frame rate while you play. Choose the display and up to eight readings on Widgets. It starts with Clokrix, and goes and comes back when its display is unplugged and plugged in again.',
      },
    ],
  },
  {
    version: '3.4.0',
    items: [
      {
        icon: 'gauge',
        title: 'Your game library, with Tune and play',
        text: 'Gaming now lists the games installed from Steam, Epic Games, GOG and Ubisoft Connect, with their covers from Steam’s own pictures on your PC. Play starts a game through its store. Tune and play first gives it Windows’ fastest settings, and lowers its own costliest ones only if Clokrix has seen it run under your goal. Nothing is asked of a store or sent to one.',
      },
      {
        icon: 'sparkles',
        title: 'Tuning keeps its place',
        text: 'Tuning a game again while its own settings still waited for it to close made Clokrix forget them. They now change as soon as it closes, as they should.',
      },
    ],
  },
  {
    version: '3.3.0',
    items: [
      {
        icon: 'end',
        title: 'Bloatware, found and cleared',
        text: 'The new Bloatware view says how many of the extras that came with Windows or your PC are running now, and how much memory they use. Each says what it is and what goes with it. Choose the ones you don’t want, then stop them (services too, each with an Undo) or remove them. Clokrix lists only extras it knows, never your own programs, and never Windows’ security.',
      },
      {
        icon: 'gauge',
        title: 'Tune a game with one button',
        text: 'Set the FPS you want in a game’s window. When it runs under that, Clokrix says what holds it back and which of the game’s settings to change first, and Tune this game does the rest: the game’s own costliest settings in Unreal Engine games, Counter-Strike 2, GTA V and Red Dead Redemption 2, Windows’ fastest settings for it, and Best performance while you play. Play again to see before and after, or undo it all.',
      },
      {
        icon: 'sparkles',
        title: 'Hidden slowdowns',
        text: 'Gaming now looks for what quietly costs every game speed: memory below its rated speed, a display below its fastest rate, one memory stick alone, an old graphics driver, or Windows set to save power. Each says how to put it right.',
      },
    ],
  },
  {
    version: '3.2.1',
    items: [
      {
        icon: 'gauge',
        title: 'The dials keep their scale',
        text: 'After the graphics driver restarted, or memory ran out, the Dashboard’s dials could lose their scale until Clokrix was started again, leaving only the needle. They keep it now, and the graphs, the model in My PC and the picture to share are drawn again by themselves.',
      },
      {
        icon: 'sparkles',
        title: 'A maximised window is not a game',
        text: 'With a taskbar that hides itself, any maximised window counted as a full-screen game: Clokrix went to the Gaming profile and hid some of the Dashboard’s cards until that program closed. It no longer does, and work and chat apps never count. While you do play, the Dashboard’s cards fill the whole width.',
      },
    ],
  },
  {
    version: '3.2.0',
    items: [
      {
        icon: 'sparkles',
        title: 'macOS settings, right here',
        text: 'On a Mac, Clokrix now changes macOS’s own settings, each change listed in System with what it was and an Undo: Low Power Mode and when the display turns off and the Mac sleeps, the apps that open at login and what runs in the background, Light or Dark, each display’s resolution and the main display, each speaker’s and microphone’s volume and which is the default, Wi-Fi and DNS, and the Trash. Health shows when the Mac restarted and the updates macOS offers.',
      },
      {
        icon: 'power',
        title: 'macOS asks first',
        text: 'What only an administrator changes, energy and DNS, comes after macOS’s own password window. Login items, Light or Dark and the Trash go through System Events and Finder, which macOS asks you about first. Brightness, Night Shift and Bluetooth open their page in System Settings.',
      },
      {
        icon: 'screen',
        title: 'Clearer choices, nothing sideways',
        text: 'In Settings and everywhere else, the highlight now sits on what you chose, whole, and the chosen word is bright. The search in Settings is in the middle. Nothing scrolls sideways, however long the name of a drive, a device or a program: it wraps instead. And the strip down the window’s right edge, kept for a scroll bar, is gone.',
      },
      {
        icon: 'lighting',
        title: 'Set-up downloads carry on',
        text: 'OpenRGB’s installer and MSI’s lighting kit now pick up where they were if the connection drops on the way, instead of failing. Clokrix still checks the whole file before it uses it.',
      },
    ],
  },
  {
    version: '3.1.2',
    items: [
      {
        icon: 'sparkles',
        title: 'Your Mac’s own drives, network and displays',
        text: 'On a Mac, Storage, Network and Displays now list the Mac’s own drives, network adapters and displays, as macOS gives them. Until now they showed made-up examples by mistake, and Health’s drive checks read those too. On Windows nothing changes in this update.',
      },
      {
        icon: 'sparkles',
        title: 'Buy Pro opens the checkout on a Mac',
        text: 'On a Mac, Buy Pro opened nothing: it now opens the checkout in your browser, as on Windows, and Clokrix turns Pro on once you have paid.',
      },
    ],
  },
  {
    version: '3.1.1',
    items: [
      {
        icon: 'sparkles',
        title: 'Clokrix for Mac, ready to download',
        text: 'The website’s Mac page now gives Clokrix for Mac to download. Nothing else changes in this update.',
      },
    ],
  },
  {
    version: '3.1.0',
    items: [
      {
        icon: 'sparkles',
        title: 'Clokrix for Mac',
        text: 'Clokrix now runs on Macs with Apple silicon, on macOS 14 or later: the chip’s load, clocks, temperatures and power, its fans, memory, storage and network, health and insights, battery health, the Benchmark, widgets and the phone app, in the same window of glass. Pro for Mac is a licence of its own; the website’s Mac page says what it does and what it can’t.',
      },
      {
        icon: 'gauge',
        title: 'At home on a Mac',
        text: 'On a Mac, Clokrix lives in the menu bar and can start when you log in. Its Frosted glass is macOS’s own, it turns solid when macOS is asked for less transparency, and its accent can follow macOS’s or the window behind it, which needs Screen Recording.',
      },
    ],
  },
  {
    version: '3.0.0',
    items: [
      {
        icon: 'sparkles',
        title: 'A new look, made of glass',
        text: 'The apps behind Clokrix show through its window: choose how much, Frosted or Clear, in Settings → Appearance. Pick any accent colour on the circle, or let it follow Windows’ accent or the video playing behind the window. The selection slides and stretches like glass.',
      },
      {
        icon: 'gauge',
        title: 'Easier to find your way',
        text: 'Settings’ windows show one part at a time, a row per setting. Gaming has a card per game with its own window, and all sessions a click away. A past benchmark run opens in its own window. Health shows one part at a time, and Insights says how to raise your Performance Score.',
      },
      {
        icon: 'power',
        title: 'Windows settings, from Clokrix',
        text: 'Power mode and plans, screen and sleep times, displays, startup apps, Game Mode and each game’s graphics card, sound, Wi-Fi, DNS and clean-up: change them where you read them. Every change is listed in System, under Changes Clokrix made, with an Undo.',
      },
      {
        icon: 'wake',
        title: 'Battery health, and why the PC restarted',
        text: 'On a laptop, Devices shows what the battery still holds of its first capacity, week by week. Health → Restarts and updates explains each restart Windows did not plan, in plain words.',
      },
      {
        icon: 'phone',
        title: 'A weekly report',
        text: 'On Monday mornings: the Performance Score then and now, the games you played and their frame rates, the hottest moment, and what is worth a look. As a notification, on your phone if you like, and in Insights.',
        phone: true,
      },
    ],
  },
  {
    version: '2.6.6',
    items: [
      {
        icon: 'wheel',
        title: 'Steer games you started first',
        text: 'Some games, Euro Truck Simulator 2 among them, may look for controllers only as they start, and miss the phone’s controller when it is plugged in later. Settings → Remote → Wheel → Keep the controller plugged in keeps it there while Clokrix runs, so a game sees it whenever it starts; it does nothing until a phone steers. Or start steering before the game.',
      },
      {
        icon: 'wheel',
        title: 'The wheel sideways on an iPhone',
        text: 'An iPhone’s browser never turns the page, so the wheel is now drawn sideways for the phone held with its top to the left, clear of the clock and the home bar, and the phone held level is straight on.',
        phone: true,
      },
    ],
  },
  {
    version: '2.6.5',
    items: [
      {
        icon: 'lighting',
        title: 'Your Royal Kludge RK61 follows the screen',
        text: 'OpenRGB doesn’t know Royal Kludge keyboards, so Clokrix now lights a wired RK61 itself, over its cable: tick it under Devices, “By Clokrix itself”. It takes the screen’s colour each time it settles on a new one, at most once a second, in the keyboard’s own Ambilight effect, so the keys fade from one colour to the next as smoothly as its rainbow. It goes back to its rainbow when lighting is off.',
      },
      {
        icon: 'lighting',
        title: 'Smoother lights',
        text: 'Lights driven through MSI Center now take up to 30 colours a second, three times as many as before, so they fade with the screen instead of stepping. The Lighting view says how many MSI Center keeps up with on your PC. If MSI Center refuses a colour now and then, or stalls for a moment, they catch up instead of staying on one colour or going back to MSI Center’s own effect until lighting is turned off and on.',
      },
      {
        icon: 'lighting',
        title: 'A colour balance for each light',
        text: 'Some fans mix white differently from others, so white or pale colours look tinted on them. Under Devices, each ticked light now has a Colour balance: show a white picture full screen and lower the red, green or blue those fans show too much of, until they look like your other lights.',
      },
      {
        icon: 'sparkles',
        title: 'Every dropdown opens again',
        text: 'On some PCs, Windows’ dropdown lists would close as soon as they opened, so nothing could be picked: the monitor lighting follows, a layout, a profile. Clokrix now draws its own lists, which stay open until you pick, and work with the keys as before.',
      },
      {
        icon: 'lighting',
        title: 'Every keyboard and mouse, named',
        text: 'The Lighting view now also lists the keyboards and mice Windows sees that nothing Clokrix uses can light yet, each with its USB ID, so you know Clokrix saw it and a screenshot says what is needed to add it.',
      },
    ],
  },
  {
    version: '2.6.4',
    items: [
      {
        icon: 'lighting',
        title: 'Light your fans through MSI Center',
        text: 'Where OpenRGB’s colours don’t reach your MSI lights but MSI Center’s Mystic Light does, the Lighting view takes you through it in numbered steps. Set up MSI lighting downloads MSI’s own lighting kit once and checks it is the one Clokrix knows; then tick the headers your fans are on, and they follow the screen through MSI Center. They go back to your Mystic Light effect when lighting is off.',
      },
    ],
  },
  {
    version: '2.6.3',
    items: [
      {
        icon: 'lighting',
        title: 'Set your fans’ LED count in Clokrix',
        text: 'A board’s header for fans or a strip has no LEDs in OpenRGB until their count is set, so those lights stay dark. The Lighting view now lists each such header: type the number of LEDs on it and press Set. Clokrix also sees a count changed in OpenRGB within 10 seconds.',
      },
    ],
  },
  {
    version: '2.6.2',
    items: [
      {
        icon: 'lighting',
        title: 'Clokrix names the program that takes your lights back',
        text: 'If your lights stay the same while lighting is on, another lighting program may be writing over them. The Lighting view now names MSI Center’s Mystic Light while its services run, and says how to stop them. It also says when a fan or strip header has no LEDs set in OpenRGB.',
      },
    ],
  },
  {
    version: '2.6.1',
    items: [
      {
        icon: 'lighting',
        title: 'Clokrix sets up OpenRGB for you',
        text: 'Lighting no longer needs OpenRGB installed by hand. With lighting on and no OpenRGB on this PC, press Set up OpenRGB: Clokrix downloads OpenRGB’s own installer, checks it is exactly the release it knows, and installs it after one Windows prompt. OpenRGB then runs in the background, starting with Windows.',
      },
    ],
  },
  {
    version: '2.6.0',
    items: [
      {
        icon: 'lighting',
        title: 'Your lights follow the screen',
        text: 'Clokrix Pro now colours your RGB keyboard, mouse and other lights with the colour glowing most on the screen, through OpenRGB: quick in games, smooth in films. Turn it on in the new Lighting view.',
      },
      {
        icon: 'wheel',
        title: 'Your phone as a steering wheel',
        text: 'A phone you allow (Settings → Remote, “Steers games”) turns into a steering wheel with pedals. This PC plays it as an Xbox controller in Euro Truck Simulator 2, SnowRunner and other driving games, straight over your Wi-Fi. Clokrix Pro.',
        phone: true,
      },
      {
        icon: 'sparkles',
        title: 'What Pro tells the checkout',
        text: 'With a Pro key, Clokrix now also tells the checkout this PC’s name, processor, graphics card and Windows and Clokrix versions, so the seller can see which PC a key is on. Nothing else about the PC is sent.',
      },
    ],
  },
  {
    version: '2.5.5',
    items: [
      {
        icon: 'gauge',
        title: 'Intel processors read on the side too',
        text: 'Clokrix now reads Intel processors on the side, as it has AMD processors since 2.5.4, so a slow processor read no longer holds up the other readings.',
      },
    ],
  },
  {
    version: '2.5.4',
    items: [
      {
        icon: 'gauge',
        title: 'More readings on time',
        text: 'Clokrix now reads AMD processors and network connections on the side too, as it has your drives since 2.5.3, so a slow read no longer holds up the other readings. On some PCs an update came almost three seconds late.',
      },
    ],
  },
  {
    version: '2.5.3',
    items: [
      {
        icon: 'sparkles',
        title: 'Screenshots are not games',
        text: 'Taking a screenshot with Windows’ Snipping Tool no longer counts as a game: Clokrix no longer switches to the Gaming profile for it or records a gaming session.',
      },
      {
        icon: 'gauge',
        title: 'Readings on time',
        text: 'Clokrix reads your drives on the side now, so the other readings never wait for them. On some PCs every fifth update came almost half a second late.',
      },
    ],
  },
  {
    version: '2.5.2',
    items: [
      {
        icon: 'sparkles',
        title: 'Clokrix Pro in rupees in India',
        text: 'In India, Clokrix Pro is now ₹10,000, including all taxes, paid in rupees; elsewhere it stays $100. The payment page shows the price for where you are, with a link to pay the other instead.',
      },
      {
        icon: 'phone',
        title: 'The phone app at Clokrix’s own address',
        text: 'Phones you pair from now on open the phone app at Clokrix’s own address. Phones already paired keep working as they are, with nothing to do.',
        phone: true,
      },
      {
        icon: 'sparkles',
        title: 'Buy Pro opens the payment page again',
        text: 'Closed the payment page before paying? Buy Pro opens the same purchase again, at once, rather than waiting half an hour. If it was paid meanwhile, the page shows your key, so nothing is bought twice.',
      },
      {
        icon: 'sparkles',
        title: 'Updates from Clokrix’s website',
        text: 'Clokrix now downloads its updates from Clokrix’s own website. However many versions behind a PC is, it goes straight to the newest in one update.',
      },
    ],
  },
  {
    version: '2.5.1',
    items: [
      {
        icon: 'sparkles',
        title: 'Clokrix Pro on Clokrix’s website',
        text: 'Buy Pro now opens Clokrix’s own website, and your key is checked there too. The terms, privacy, refunds and how to reach us are at the foot of every page.',
      },
    ],
  },
  {
    version: '2.5.0',
    items: [
      {
        icon: 'sparkles',
        title: 'Glass, everywhere',
        text: 'Every theme turns to glass: see-through cards over a more colourful wash, frosted bars and menus, and on Windows 11 the desktop frosted behind the window. The phone app too. Settings → Appearance → Glass effects turns it off.',
        phone: true,
      },
      {
        icon: 'sparkles',
        title: 'Clokrix Pro, with 7 days to try it',
        text: 'Clokrix now comes as Free and Pro. Free keeps the Dashboard and Settings; Pro keeps everything else, for $100 once, for life, on one PC. Every PC has Pro for 7 days from this update; Settings → Clokrix Pro buys it, or takes a key.',
      },
      {
        icon: 'sparkles',
        title: 'Settings, simpler',
        text: 'Settings is six tiles, each saying how it is set. Click one and it opens in a window over the page, growing smoothly out of the tile; Escape or a click beside it closes it. Search finds any setting by name and opens it there. Each setting says what it does in a line, with More for the rest and Advanced for what is rarely needed.',
      },
      {
        icon: 'gauge',
        title: 'Shorter recent lists',
        text: 'Health’s recent events show the latest 5, with a chip for each part of the PC (CPU, GPU, Memory and more); Settings → Phone and remote → Activity shows the latest 3 things your phones did. Show all brings back the rest.',
      },
    ],
  },
  {
    version: '2.4.0',
    items: [
      {
        icon: 'fan',
        title: 'Gigabyte’s second sensor chip',
        text: 'Gigabyte boards with a second ITE chip (IT8790E, IT8792E or IT87952E) now show its fans and temperatures too, such as System Fan 4 to 6 and System 2, and on the boards Clokrix knows, its PCIe temperature and some of its voltages. They are shown only: the board’s own controller drives those fans.',
      },
      {
        icon: 'sparkles',
        title: 'Memory timings on 11th gen laptops',
        text: 'On Intel’s 11th gen laptop CPUs (Tiger Lake, such as the Core i7-1165G7 or i7-11800H), the Memory card now shows the data rate and CL-tRCD-tRP-tRAS of DDR4 and LPDDR4X memory.',
      },
    ],
  },
  {
    version: '2.3.0',
    items: [
      {
        icon: 'fan',
        title: 'Gigabyte boards’ sensors',
        text: 'Boards with an ITE IT8620E to IT8698E, as most Gigabyte boards have, now show their fans, temperatures and voltages, named as Gigabyte names them. They are shown only: fan control stays on the boards it was checked on. The second chip some of these boards have, with a few more fans, isn’t read yet.',
      },
      {
        icon: 'sparkles',
        title: 'More memory timings',
        text: 'The Memory card now shows the running timings on AM4 (Ryzen 1000 to 5000, DDR4), in the same detail as on AM5. On Intel’s 10th and 11th gen desktop CPUs and the Core Ultra 200S, it shows the data rate and CL-tRCD-tRP-tRAS.',
      },
      {
        icon: 'gpu',
        title: 'GPU tuning on more GeForce cards',
        text: 'Where NVIDIA’s driver gives Clokrix no clock offsets through NVML, or refuses to set them, GPU tuning now sets the core and memory offsets through NVAPI, as overclocking tools do. The power limit is set as before.',
      },
    ],
  },
  {
    version: '2.2.0',
    items: [
      {
        icon: 'sparkles',
        title: 'Vyro is now Clokrix',
        text: 'A new name and a new logo. Your settings, layouts, widgets, alert rules, history and “Start with Windows” came along; share cards and reports are now in Pictures › Clokrix and Documents › Clokrix Reports. If you had pinned Vyro to the taskbar, pin Clokrix.',
      },
      {
        icon: 'phone',
        title: 'Pair your phones again',
        text: 'The phone app has a new address, with the new name. In Settings › Remote, pair each phone again, then add the new app to its home screen, turn its notifications on and remove the old one. A phone on this network stays paired; Windows may ask once to let Clokrix answer it.',
      },
    ],
  },
  {
    version: '2.1.0',
    items: [
      {
        icon: 'gauge',
        title: 'Intel CPUs read',
        text: 'On Intel Core CPUs Clokrix now reads the package’s and each core’s temperature, the package, cores and graphics power, the core voltage and the effective clock, and says when heat or the power limit holds the CPU back. Cores are named P-core and E-core.',
      },
      {
        icon: 'fan',
        title: 'ASUS boards’ sensors',
        text: 'Boards with a Nuvoton NCT6791D to NCT6799D, as most ASUS boards and many ASRock ones have, now show their fans, temperatures and voltages, named as ASUS names them. They are shown only: fan control stays on the boards it was checked on.',
      },
      {
        icon: 'sparkles',
        title: 'Memory on Intel',
        text: 'On Intel 12th to 14th gen, the Memory card shows the running timings: the data rate and CL-tRCD-tRP-tRAS. DDR4 modules that have a temperature sensor show it there too.',
      },
    ],
  },
  {
    version: '2.0.4',
    items: [
      {
        icon: 'sparkles',
        title: 'Links land on their card',
        text: 'The top bar’s update chip, the Dashboard’s “Change profile”, Gaming’s “Turn it on in Settings” and an alert’s notice now open on the card they name, as Ctrl K does.',
      },
      {
        icon: 'sparkles',
        title: 'Each view where you left it',
        text: 'Each view keeps its own place: it opens where you left it, at first at its top, not as far down as the view before. A link from another view shows it from its top.',
      },
      {
        icon: 'gauge',
        title: 'Missing readings say why',
        text: 'On a CPU Clokrix doesn’t read, which today is any Intel CPU, the CPU and Power cards, Health and Diagnostics say “not read on this CPU” instead of asking for PawnIO, which is already installed. Health’s notes on boards and drives give the real reason too.',
      },
      {
        icon: 'end',
        title: 'An update that stalls ends',
        text: 'An update’s download that stops getting data now ends after a minute and says to check the internet connection, instead of holding Settings → Updates until Clokrix restarts.',
      },
      {
        icon: 'sparkles',
        title: 'Time across a clock change',
        text: 'History’s time labels stay on round hours across a change of daylight saving time, and Hardware’s changes call the right day “Yesterday” after one.',
      },
    ],
  },
  {
    version: '2.0.3',
    items: [
      {
        icon: 'sparkles',
        title: 'Ctrl K lands on the card',
        text: 'Going to a part of Settings with Ctrl K, or to Remote by its chip in the top bar, now lands on that card, even just after Clokrix starts while the cards are still being placed. Ctrl K’s Alerts and Diagnostics go to their part of Health.',
      },
      {
        icon: 'wake',
        title: 'Updates looked for every day',
        text: 'Clokrix now looks for updates once a day by the clock, so a PC that sleeps at night no longer goes days without looking. A look that fails, or gets no answer, is tried again within the hour.',
      },
    ],
  },
  {
    version: '2.0.2',
    items: [
      {
        icon: 'sparkles',
        title: 'Cards that fill the window',
        text: 'Each view picks the columns its cards fill best, moves a card a few places where that closes a gap, and lets each card reach down to the next: no gaps, and one straight last line. Cards rearrange when the window changes size, not when one you’re using grows.',
      },
      {
        icon: 'sparkles',
        title: 'Cards you can move',
        text: 'Drag a card by the grip in its title row, or focus the grip and use the arrow keys. Each view keeps its own order, exactly as you left it at that window size; Settings → Appearance → Put cards back undoes it.',
      },
      {
        icon: 'screen',
        title: 'No sideways scrolling',
        text: 'Narrowing the window could leave a card squeezed at its right edge and the window scrolling sideways. Nothing in Clokrix scrolls sideways now, and tables fit, down to the narrowest window.',
      },
      {
        icon: 'gauge',
        title: 'Search that keeps up',
        text: 'Typing in Ctrl K’s search no longer lags behind your keys, even over Settings: the window behind it is dimmed now, not blurred.',
      },
      {
        icon: 'phone',
        title: 'Fewer battery notifications',
        text: 'A device’s low battery now reaches your phone when it runs low and again when it runs lower, not at every change of its level, and not again until it has been charged.',
      },
    ],
  },
  {
    version: '2.0.1',
    items: [
      {
        icon: 'screen',
        title: 'The full picture on mobile data',
        text: 'Where your phone has no direct path to this PC (most mobile networks), the screen can now go through a TURN server, in HD and with no time limit, instead of the slow view. The relay’s owner turns it on; the slow view’s “Why the slow view?” gives this PC’s room for it.',
        phone: true,
      },
      {
        icon: 'sparkles',
        title: 'Disconnect that shows',
        text: 'Headphones or a phone paired over both Bluetooth and Bluetooth LE showed Connected after Disconnect had worked. They now show what Settings shows, and Disconnect on a phone drops its whole connection, not only its calls.',
      },
      {
        icon: 'phone',
        title: 'A phone’s battery to the percent',
        text: 'A phone’s battery now shows as Windows shows it: an iPhone at 56 % showed 60 %, the step its hands-free connection reports.',
      },
    ],
  },
  {
    version: '2.0.0',
    items: [
      {
        icon: 'phone',
        title: 'Notifications on your phone',
        text: 'Turn them on in More → Notifications on your phone: alerts, a low mouse or headset battery, game summaries and this PC going quiet reach you even with the app closed. Each is sealed for your phone on this PC; the relay passes it on and can’t read it.',
        phone: true,
      },
      {
        icon: 'power',
        title: 'Told when this PC stops answering',
        text: 'If this PC loses power, crashes or drops off its network and is not back within a few minutes, your phone hears it, and again when it is back. Shutting down, restarting and sleeping say nothing.',
        phone: true,
      },
      {
        icon: 'gpu',
        title: 'GPU tuning for AMD and Intel',
        text: 'Radeon RX 6000 to RX 9000 and Arc A- and B-series cards get the presets, your own settings, the stability test and “Find my best”, through AMD’s and Intel’s own driver interfaces, as NVIDIA cards have since 1.6.',
      },
      {
        icon: 'phone',
        title: 'Which phones get notifications',
        text: 'Settings → Remote says which paired phones get notifications. Each phone turns them on and off for itself.',
      },
    ],
  },
  {
    version: '1.7.8',
    items: [
      {
        icon: 'wake',
        title: 'Wake a PC through another',
        text: '“Wake” on a sleeping PC’s page on your phone now has another of your PCs wake it, rather than always saying none could.',
        phone: true,
      },
      {
        icon: 'screen',
        title: 'Leaving a PC ends its screen session',
        text: 'Going to your list of PCs, opening another PC, scanning a code or signing out while your phone shows this PC’s screen now ends the session at once, not up to a minute later.',
        phone: true,
      },
      {
        icon: 'screen',
        title: 'HD stays HD on mobile data',
        text: 'Moving onto mobile data during a session no longer shows SD on your phone while this PC goes on sending HD: the session keeps its quality until you switch it.',
        phone: true,
      },
      {
        icon: 'phone',
        title: 'Your phone on a slow connection',
        text: 'Processes and More now wait for this PC’s last answer before asking again, and the Screen tab asks again for this PC’s monitors when it could not get them.',
        phone: true,
      },
      {
        icon: 'screen',
        title: 'A new relay address ends a phone session',
        text: 'Changing the relay address in Settings → Remote signs every phone out, and now ends a phone’s session with this PC’s screen too.',
      },
      {
        icon: 'phone',
        title: 'A phone’s session ends with its pairing',
        text: 'A phone that signs itself out of this PC, or whose pairing runs out, now has its session with this PC’s screen ended at once.',
      },
    ],
  },
  {
    version: '1.7.7',
    items: [
      {
        icon: 'screen',
        title: 'Your screen stays on your phone through a dropped connection',
        text: 'The phone now keeps showing this PC’s screen when its connection drops for a moment, as when it changes networks, and the slow view reconnects rather than ending.',
        phone: true,
      },
      {
        icon: 'screen',
        title: 'Another monitor without locking',
        text: 'With “Lock this PC when a phone’s session ends” on, choosing another monitor on your phone, or its falling back to the slow view, no longer locks this PC in between.',
      },
      {
        icon: 'mic',
        title: 'Your phone’s microphone ends with its session',
        text: 'A session’s end no longer leaves your phone’s microphone as Windows’ default for a few seconds after, and Clokrix puts yours back as it closes.',
      },
      {
        icon: 'mic',
        title: 'A voice clip you cancel stops',
        text: 'Closing the clip sheet while a clip sends, or tapping its new Cancel, now stops sending it, so it no longer lands on this PC later.',
        phone: true,
      },
      {
        icon: 'phone',
        title: 'Pages that keep what they showed',
        text: 'One refresh that fails no longer empties a page on your phone: Health, Processes, Devices and More keep what this PC said last.',
        phone: true,
      },
    ],
  },
  {
    version: '1.7.6',
    items: [
      {
        icon: 'mic',
        title: 'Your phone’s microphone stays the one Windows hears',
        text: 'Turning your phone’s microphone off and on again just as it starts no longer leaves Windows’ apps hearing this PC’s own microphone instead of your phone’s.',
      },
      {
        icon: 'screen',
        title: 'Updates end a phone session first',
        text: 'Installing an update while your phone shows this PC’s screen now lets go of keys the phone held, and puts your default microphone back, before Clokrix closes for the installer.',
      },
    ],
  },
  {
    version: '1.7.5',
    items: [
      {
        icon: 'screen',
        title: 'Minutes left that count down',
        text: 'While your phone shows this PC’s screen through the slow view, Settings → Remote now counts its minutes left for today down as they go, not only when Settings opens.',
      },
      {
        icon: 'screen',
        title: 'Text with a hidden character still types',
        text: 'Text typed from your phone that holds an invisible control character, as some pasted text does, now types without it here, rather than not at all.',
      },
    ],
  },
  {
    version: '1.7.4',
    items: [
      {
        icon: 'screen',
        title: 'Taps that follow a new resolution',
        text: 'When this PC’s resolution changes while your phone shows its screen (set here, or by a game), taps from the phone now land where they are shown, not where the screen used to be.',
      },
    ],
  },
  {
    version: '1.7.3',
    items: [
      {
        icon: 'screen',
        title: 'Keys from your phone let go when a session ends',
        text: 'Ctrl, Alt, Shift or Win tapped on your phone, or a drag, no longer stays held down on this PC when its screen session ends first: whoever uses the PC next types letters, not shortcuts.',
      },
    ],
  },
  {
    version: '1.7.2',
    items: [
      {
        icon: 'gpu',
        title: 'Back to stock when the driver refuses a setting',
        text: 'If the driver takes some of a tuning’s settings but refuses the next, the card now goes back to stock, rather than keeping those it took while Clokrix showed Stock.',
      },
      {
        icon: 'phone',
        title: 'Updates from your phone ask first',
        text: 'Someone at this PC must allow an update, and Clokrix closes here while it installs, so your phone now asks before it starts one. While this PC is locked, install it here.',
      },
    ],
  },
  {
    version: '1.7.1',
    items: [
      {
        icon: 'sparkles',
        title: 'What 1.5 and 1.6 brought',
        text: 'After an update from Clokrix 1.4, 1.7.0 showed only its own news. What’s new now shows every version’s, and Settings → Updates → What’s new lists them all.',
      },
      {
        icon: 'mic',
        title: 'Voice clips that say when the connection drops',
        text: 'A clip sent from your phone as the connection is lost now says so, rather than “Sending…” for good.',
      },
    ],
  },
  {
    version: '1.7.0',
    items: [
      {
        icon: 'screen',
        title: 'This PC’s screen on your phone',
        text: 'See it and use it from anywhere: tap to click, hold for a right click, two fingers to scroll, pinch to zoom, and type. Allow it per phone in Settings → Remote.',
        phone: true,
      },
      {
        icon: 'sparkles',
        title: 'Always shows something',
        text: 'Where no direct connection can be made, the phone shows a picture at a time through the relay instead.',
        phone: true,
      },
      {
        icon: 'phone',
        title: 'A new phone app',
        text: 'Tabs at the bottom within your thumb’s reach, sheets that rise from below, and a little motion throughout. Everything fits your phone’s width.',
        phone: true,
      },
      {
        icon: 'screen',
        title: 'Full screen',
        text: 'The PC’s screen fills your phone, turned sideways for a wide screen where the phone allows. Its controls step aside until you need them.',
        phone: true,
      },
      {
        icon: 'gauge',
        title: 'HD or SD',
        text: 'On mobile data the phone asks which you’d like: SD uses about a fifth of the data. Switch any time from the toolbar.',
        phone: true,
      },
      {
        icon: 'mic',
        title: 'Voice clips for your chats',
        text: 'Record a clip on your phone: it lands on this PC’s clipboard as a file, ready to paste into WhatsApp Web or any chat.',
        phone: true,
      },
      {
        icon: 'mic',
        title: 'Your phone as this PC’s microphone',
        text: 'With the free VB-CABLE installed here, the phone’s Mic button lets apps on this PC hear you, WhatsApp’s voice notes too. Settings → Remote says more.',
        phone: true,
      },
    ],
  },
  {
    version: '1.6.0',
    items: [
      {
        icon: 'gpu',
        title: 'GPU tuning for NVIDIA cards',
        text: 'Presets made for your card (Quiet, Efficient, Performance) and your own settings, within the limits the driver allows. Open GPU tuning in the Performance group.',
      },
      {
        icon: 'gauge',
        title: 'Test before you trust it',
        text: 'A 5-minute stability test checks a setting, and Find my best works out the most your card keeps up with.',
      },
      {
        icon: 'sparkles',
        title: 'Back to stock whenever you want',
        text: 'Too hot, a crash or another tuning program puts the card back to stock by itself. The top bar and the tray always offer Stock.',
      },
      {
        icon: 'phone',
        title: 'Switch presets from your phone',
        text: 'A phone allowed to change this PC can pick Stock or a tested preset.',
        phone: true,
      },
    ],
  },
  {
    version: '1.5.0',
    items: [
      {
        icon: 'phone',
        title: 'Control this PC from your phone',
        text: 'On a phone you allow in Settings → Remote: change the profile and fans, turn alerts on or off, run a benchmark or diagnostics, and connect devices.',
        phone: true,
      },
      {
        icon: 'end',
        title: 'End a task',
        text: 'End a program that has stopped responding, from Processes here or from your phone.',
        phone: true,
      },
      {
        icon: 'power',
        title: 'Shut down, restart, sleep or lock from your phone',
        text: 'A shutdown or restart counts down here first, with Cancel.',
        phone: true,
      },
      {
        icon: 'wake',
        title: 'Wake a PC from your phone',
        text: 'Another Clokrix PC on the same network sends the wake signal. Turn on Wake from phone in Settings → Remote.',
        phone: true,
      },
      {
        icon: 'fan',
        title: 'Fans you can see',
        text: 'My PC’s case is open where its fans are, so they show from outside.',
      },
      {
        icon: 'gauge',
        title: 'CPU use as Task Manager shows it',
        text: 'And the gauges follow it more closely.',
      },
    ],
  },
];

/** -1, 0 or 1; a version that is not `major.minor.patch` counts as 0.0.0. */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) => {
    const core = v.trim().split(/[-+]/)[0] ?? '';
    const n = core.split('.').map((x) => Number(x));
    return n.length <= 3 && n.every((x) => Number.isInteger(x) && x >= 0) ? [n[0] ?? 0, n[1] ?? 0, n[2] ?? 0] : [0, 0, 0];
  };
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

/** The first Clokrix for a Mac (3.1): the versions before were Windows' only. */
export const MAC_FIRST = '3.1.0';

/** The versions this computer's Clokrix had: from 3.1 on a Mac. */
export function notesFor(mac: boolean, notes: Release[] = NOTES): Release[] {
  return mac ? notes.filter((r) => compareVersions(r.version, MAC_FIRST) >= 0) : notes;
}

/** The notes to show after an update from `from` to `current`, newest first. `from` null: a
 * Clokrix before 1.5, which kept no version, so every version's notes up to `current` (they begin
 * at 1.5, and 1.5 and 1.6 were released only within 1.7). */
export function notesSince(from: string | null, current: string, notes: Release[] = NOTES): Release[] {
  const upTo = notes.filter((r) => compareVersions(r.version, current) <= 0);
  if (from === null) return upTo;
  return upTo.filter((r) => compareVersions(r.version, from) > 0);
}

/** The phone's notes (1.7) for a PC whose Clokrix is `pc`, after those it showed up to `seen`:
 * only up to the PC's version, since the phone app is newer than a PC not yet updated (the relay
 * serves it to every phone) and what it brings needs the PC's Clokrix too. `upTo`: the version to
 * remember once shown, so the rest shows when the PC is updated. */
export function phoneNotes(seen: string | null, pc: string, notes: Release[] = NOTES): { upTo: string; items: NoteItem[] } {
  const newest = notes[0]?.version ?? '';
  const upTo = compareVersions(pc, newest) < 0 ? pc : newest;
  return { upTo, items: notesSince(seen, upTo, notes).flatMap((r) => r.items.filter((i) => i.phone)) };
}

/** "1.5.0" → "1.5"; a patch version stays whole ("1.5.1"). */
export function shortVersion(v: string): string {
  return v.replace(/^(\d+\.\d+)\.0$/, '$1');
}
