//! The extras Clokrix knows (3.3): what each is, what stops working without it, and how it is
//! found on a PC. Written for Clokrix from Windows' own names for them.
//!
//! Left out on purpose, so they are never offered: Windows Security and its services, Edge and
//! WebView2 (Clokrix's own window needs it), the Microsoft Store and its frameworks, drivers,
//! Windows Update, search and printing.

use super::{Care, Group, Known};

const NONE: &[&str] = &[];

const fn app(
    id: &'static str,
    name: &'static str,
    what: &'static str,
    without: &'static str,
    packages: &'static [&'static str],
) -> Known {
    Known {
        id,
        name,
        group: Group::Windows,
        care: Care::Fine,
        what,
        without,
        packages,
        services: NONE,
        programs: NONE,
        exes: NONE,
    }
}

const fn service(
    id: &'static str,
    name: &'static str,
    what: &'static str,
    without: &'static str,
    services: &'static [&'static str],
) -> Known {
    Known {
        services,
        ..app(id, name, what, without, NONE)
    }
}

const fn of(group: Group, k: Known) -> Known {
    Known { group, ..k }
}

const fn check(k: Known) -> Known {
    Known {
        care: Care::Check,
        ..k
    }
}

pub const KNOWN: &[Known] = &[
    // --- Windows' own extras. -----------------------------------------------------------------
    app(
        "news",
        "Microsoft News",
        "News headlines from MSN.",
        "The News app goes. News in a browser still works.",
        &["Microsoft.BingNews"],
    ),
    app(
        "weather",
        "MSN Weather",
        "Weather forecasts from MSN.",
        "The Weather app goes.",
        &["Microsoft.BingWeather"],
    ),
    app(
        "bing-search",
        "Bing in Windows Search",
        "Adds web results from Bing to the Start menu's search.",
        "Start searches this PC only.",
        &["Microsoft.BingSearch"],
    ),
    app(
        "widgets",
        "Widgets",
        "The board of news, weather and stocks behind the taskbar's Widgets button.",
        "The Widgets board stays empty or its button goes.",
        &["MicrosoftWindows.Client.WebExperience"],
    ),
    app(
        "copilot",
        "Microsoft Copilot",
        "Microsoft's AI assistant app.",
        "The Copilot app goes. Copilot in a browser still works.",
        &["Microsoft.Copilot", "Microsoft.Windows.Ai.Copilot.Provider"],
    ),
    app(
        "cortana",
        "Cortana",
        "Microsoft's old voice assistant, which Microsoft has retired.",
        "Nothing that still works.",
        &["Microsoft.549981C3F5F10"],
    ),
    app(
        "office-hub",
        "Microsoft 365 (Office) app",
        "The shortcut app that advertises and opens Office.",
        "Word, Excel and the others stay if you have them.",
        &["Microsoft.MicrosoftOfficeHub"],
    ),
    app(
        "teams",
        "Microsoft Teams (personal)",
        "Chat and calls, put on new PCs by Windows.",
        "Teams goes. Keep it if you use it for work or school.",
        &["MicrosoftTeams"],
    ),
    check(app(
        "teams-new",
        "Microsoft Teams",
        "Chat and meetings, for work, school and home.",
        "Teams goes. Keep it if you use it for work or school.",
        &["MSTeams"],
    )),
    app(
        "clipchamp",
        "Clipchamp",
        "Microsoft's video editor.",
        "The editor goes, with any drafts kept only on this PC.",
        &["Clipchamp.Clipchamp"],
    ),
    app(
        "solitaire",
        "Solitaire Collection",
        "Card games with adverts.",
        "The games go.",
        &["Microsoft.MicrosoftSolitaireCollection"],
    ),
    app(
        "feedback-hub",
        "Feedback Hub",
        "Sends Microsoft reports about Windows.",
        "Reports can no longer be sent from this PC.",
        &["Microsoft.WindowsFeedbackHub"],
    ),
    app(
        "get-help",
        "Get Help",
        "Microsoft's support app.",
        "Windows' troubleshooters open a web page instead.",
        &["Microsoft.GetHelp"],
    ),
    app(
        "tips",
        "Tips",
        "Shows how to use Windows.",
        "The Tips app goes.",
        &["Microsoft.Getstarted"],
    ),
    app(
        "maps",
        "Windows Maps",
        "Microsoft's maps app.",
        "Maps saved for offline use go too.",
        &["Microsoft.WindowsMaps"],
    ),
    app(
        "people",
        "People",
        "The old contacts app.",
        "Contacts stay in your Microsoft account.",
        &["Microsoft.People"],
    ),
    check(app(
        "phone-link",
        "Phone Link",
        "Shows your phone's messages, calls and photos on the PC.",
        "The PC no longer shows your phone.",
        &["Microsoft.YourPhone"],
    )),
    check(app(
        "outlook-new",
        "Outlook (new)",
        "The mail app Windows puts on every PC.",
        "Mail from it no longer arrives here. Your mailbox stays online.",
        &["Microsoft.OutlookForWindows"],
    )),
    app(
        "mail-calendar",
        "Mail and Calendar",
        "Windows' old mail app, which Outlook replaced.",
        "Your mailbox stays online.",
        &["microsoft.windowscommunicationsapps"],
    ),
    app(
        "movies-tv",
        "Movies & TV",
        "Microsoft's old video player and store.",
        "Videos open in Media Player.",
        &["Microsoft.ZuneVideo"],
    ),
    app(
        "power-automate",
        "Power Automate",
        "Records and replays tasks on the PC.",
        "Flows you made for the desktop no longer run.",
        &["Microsoft.PowerAutomateDesktop"],
    ),
    app(
        "todo",
        "Microsoft To Do",
        "Task lists.",
        "Your lists stay in your Microsoft account.",
        &["Microsoft.Todos"],
    ),
    app(
        "dev-home",
        "Dev Home",
        "A dashboard for programmers, which Microsoft has retired.",
        "The dashboard goes.",
        &["Microsoft.Windows.DevHome"],
    ),
    app(
        "family",
        "Microsoft Family",
        "Shows a family group's screen time and limits.",
        "Limits a parent set stay in force.",
        &["MicrosoftCorporationII.MicrosoftFamily"],
    ),
    app(
        "skype",
        "Skype",
        "Microsoft's old calling app, which has closed.",
        "Nothing that still works.",
        &["Microsoft.SkypeApp"],
    ),
    app(
        "3d-apps",
        "3D Viewer, 3D Builder, Print 3D and Paint 3D",
        "Old apps for 3D models.",
        "3D files no longer open in them. Paint stays.",
        &[
            "Microsoft.Microsoft3DViewer",
            "Microsoft.3DBuilder",
            "Microsoft.Print3D",
            "Microsoft.MSPaint",
        ],
    ),
    app(
        "mixed-reality",
        "Mixed Reality Portal",
        "For Windows Mixed Reality headsets, which Microsoft has retired.",
        "Such a headset no longer works with this PC.",
        &["Microsoft.MixedReality.Portal"],
    ),
    check(app(
        "game-bar",
        "Xbox Game Bar",
        "Windows' own game overlay and recorder (Win G).",
        "Win G no longer records, and Xbox invitations no longer show in games.",
        &["Microsoft.XboxGamingOverlay"],
    )),
    app(
        "xbox-console",
        "Xbox Console Companion",
        "The old Xbox app, which the new one replaced.",
        "The new Xbox app stays.",
        &["Microsoft.XboxApp"],
    ),
    check(app(
        "xbox-app",
        "Xbox app",
        "Game Pass and games bought from Microsoft.",
        "Games from Game Pass can no longer be installed or updated.",
        &["Microsoft.GamingApp"],
    )),
    check(Known {
        exes: &["onedrive.exe"],
        programs: &["Microsoft OneDrive"],
        ..app(
            "onedrive",
            "OneDrive",
            "Copies your files to Microsoft's cloud, often your Desktop and Documents too.",
            "Files kept online only stay on onedrive.com and leave this PC.",
            NONE,
        )
    }),
    // --- Windows services. --------------------------------------------------------------------
    service(
        "telemetry",
        "Windows telemetry",
        "Sends Microsoft how this PC is used (Connected User Experiences and Telemetry).",
        "Feedback Hub and some tailored tips stop.",
        &["DiagTrack", "dmwappushservice"],
    ),
    service(
        "maps-service",
        "Downloaded Maps Manager",
        "Keeps offline maps up to date.",
        "Offline maps are no longer updated.",
        &["MapsBroker"],
    ),
    service(
        "retail-demo",
        "Retail Demo",
        "Plays the demo on PCs in shops.",
        "Nothing on a PC of your own.",
        &["RetailDemo"],
    ),
    service(
        "fax",
        "Fax",
        "Sends and receives faxes.",
        "This PC no longer faxes.",
        &["Fax"],
    ),
    service(
        "media-sharing",
        "Media Player network sharing",
        "Shares Windows Media Player Legacy's library with other devices.",
        "TVs and consoles no longer see that library.",
        &["WMPNetworkSvc"],
    ),
    check(service(
        "xbox-services",
        "Xbox Live services",
        "Sign-in, saved games and multiplayer for games from Microsoft.",
        "Games from Game Pass and the Microsoft Store may not sign in or save.",
        &["XblAuthManager", "XblGameSave", "XboxNetApiSvc"],
    )),
    check(service(
        "geolocation",
        "Location service",
        "Tells apps where this PC is.",
        "Weather, maps and automatic time zone no longer know where you are.",
        &["lfsvc"],
    )),
    // --- Security trials that came with the PC. --------------------------------------------------
    of(
        Group::Trials,
        Known {
            programs: &["McAfee"],
            exes: &["mcuicnt.exe", "mcafee.exe", "mfemms.exe", "mmsshost.exe"],
            ..check(app(
                "mcafee",
                "McAfee",
                "Antivirus, often a trial that came with the PC.",
                "Windows Security takes over by itself.",
                &["5A894077.McAfeeSecurity"],
            ))
        },
    ),
    of(
        Group::Trials,
        Known {
            programs: &["Norton 360", "Norton Security", "Norton AntiVirus"],
            exes: &["nortonsecurity.exe", "nortonui.exe", "nortonsvc.exe"],
            ..check(app(
                "norton",
                "Norton",
                "Antivirus, often a trial that came with the PC.",
                "Windows Security takes over by itself.",
                NONE,
            ))
        },
    ),
    // --- The PC maker's extras. ---------------------------------------------------------------
    of(
        Group::Maker,
        Known {
            services: &[
                "HpTouchpointAnalyticsService",
                "HPAppHelperCap",
                "HPDiagsCap",
                "HPNetworkCap",
                "HPSysInfoCap",
            ],
            programs: &["HP Support Assistant", "HP Documentation"],
            ..check(app(
                "hp",
                "HP's support and analytics",
                "HP's support app, and services that report on the PC.",
                "HP's own update reminders stop. Fan and lighting control in OMEN stays.",
                &[
                    "AD2F1837.HPSupportAssistant",
                    "AD2F1837.HPPCHardwareDiagnosticsWindows",
                    "AD2F1837.HPPrivacySettings",
                    "AD2F1837.HPQuickDrop",
                    "AD2F1837.HPSystemInformation",
                    "AD2F1837.myHP",
                ],
            ))
        },
    ),
    of(
        Group::Maker,
        Known {
            services: &[
                "SupportAssistAgent",
                "DDVDataCollector",
                "DDVRulesProcessor",
                "DDVCollectorSvcApi",
            ],
            programs: &["Dell SupportAssist", "Dell Digital Delivery"],
            ..check(app(
                "dell",
                "Dell SupportAssist and Digital Delivery",
                "Dell's support app, and services that report on the PC.",
                "Dell's own driver reminders stop.",
                &[
                    "DellInc.DellSupportAssistforPCs",
                    "DellInc.DellDigitalDelivery",
                    "DellInc.PartnerPromo",
                ],
            ))
        },
    ),
    of(
        Group::Maker,
        Known {
            services: &["ImControllerService", "LenovoVantageService"],
            programs: &["Lenovo Vantage Service", "Lenovo Welcome"],
            ..check(app(
                "lenovo",
                "Lenovo Vantage",
                "Lenovo's support app: updates, battery limits and keyboard settings.",
                "Its battery limit and keyboard settings can no longer be changed.",
                &["E046963F.LenovoCompanion"],
            ))
        },
    ),
    of(
        Group::Maker,
        Known {
            services: &["ArmouryCrateService", "ArmouryCrateControlInterface"],
            programs: &["ARMOURY CRATE Lite Service", "ARMOURY CRATE Service"],
            ..check(app(
                "armoury-crate",
                "ASUS Armoury Crate",
                "ASUS's app for lights, fans and drivers.",
                "Lights and fan modes set in it can no longer be changed.",
                &["B9ECED6F.ArmouryCrate"],
            ))
        },
    ),
    of(
        Group::Maker,
        check(app(
            "myasus",
            "MyASUS",
            "ASUS's support app: updates and battery care.",
            "Its battery limit can no longer be changed.",
            &["B9ECED6F.ASUSPCAssistant"],
        )),
    ),
    of(
        Group::Maker,
        Known {
            services: &[
                "MSI_Center_Service",
                "MSI Foundation Service",
                "MSI_Case_Service",
                "Mystic_Light_Service",
            ],
            programs: &["MSI Center"],
            ..check(app(
                "msi-center",
                "MSI Center",
                "MSI's app for lights, fans and drivers.",
                "Clokrix can light an MSI board's own lights only while it is installed.",
                &["9426MICRO-STARINTERNATION.MSICenter"],
            ))
        },
    ),
    // --- Helpers other programs leave running. -------------------------------------------------
    of(
        Group::Helpers,
        check(service(
            "adobe-update",
            "Adobe updater",
            "Looks for updates to Adobe Acrobat.",
            "Acrobat no longer updates by itself: update it from its Help menu.",
            &["AdobeARMservice"],
        )),
    ),
    of(
        Group::Helpers,
        check(service(
            "adobe-genuine",
            "Adobe Genuine Service",
            "Checks that Adobe's programs are licensed.",
            "Adobe may turn it on again with an update.",
            &["AGSService", "AGMService"],
        )),
    ),
    // --- Other apps put on new PCs. -----------------------------------------------------------
    of(
        Group::Preloaded,
        app(
            "linkedin",
            "LinkedIn",
            "LinkedIn's app, put on new PCs by Windows.",
            "LinkedIn in a browser still works.",
            &["7EE7776C.LinkedInforWindows"],
        ),
    ),
    of(
        Group::Preloaded,
        app(
            "tiktok",
            "TikTok",
            "TikTok's app, put on new PCs by Windows.",
            "TikTok in a browser still works.",
            &["BytedancePte.Ltd.TikTok"],
        ),
    ),
    of(
        Group::Preloaded,
        app(
            "facebook",
            "Facebook and Instagram",
            "Meta's apps, often put on new PCs.",
            "Both still work in a browser.",
            &[
                "FACEBOOK.FACEBOOK",
                "Facebook.Instagram",
                "Facebook.InstagramBeta",
            ],
        ),
    ),
    of(
        Group::Preloaded,
        check(app(
            "streaming",
            "Netflix, Prime Video and Disney+",
            "Streaming apps, often put on new PCs.",
            "All three still work in a browser. Downloaded shows go.",
            &[
                "4DF9E0F8.Netflix",
                "AmazonVideo.PrimeVideo",
                "Disney.37853FC22B2CE",
            ],
        )),
    ),
    of(
        Group::Preloaded,
        app(
            "candy-crush",
            "Candy Crush and other promoted games",
            "Games Windows installs from adverts.",
            "The games go, with progress kept only on this PC.",
            &[
                "king.com.CandyCrushSaga",
                "king.com.CandyCrushSodaSaga",
                "king.com.CandyCrushFriends",
                "king.com.BubbleWitch3Saga",
                "A278AB0D.MarchofEmpires",
                "A278AB0D.DisneyMagicKingdoms",
                "828B5831.HiddenCityMysteryofShadows",
            ],
        ),
    ),
];
