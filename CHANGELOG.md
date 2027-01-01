## Unreleased

### Fixed
- A new follow-up date stays when the task is edited in Apple Reminders. Before, the app on the phone dropped the mark of the reminder, and the board showed the due date as follow-up or a follow-up without date

## 1.10.0 - 2026-12-26

### Thanks
- A big thank you to [@horizoncambodge](https://github.com/horizoncambodge) for making notes and completed tasks work better: links and underscores in notes ([#18](https://github.com/its-sven/Tasks-Board/pull/18)), completed tasks of every list opening from collections ([#19](https://github.com/its-sven/Tasks-Board/pull/19)) and links in notes opening in a new tab ([#20](https://github.com/its-sven/Tasks-Board/pull/20)). Thank you once again!

### Added
- Lists shared with a Nextcloud team: members of the team can be assigned and mentioned and get notifications and reminders, like members of a group
- Task lists shared with a team show up in the resources of the team, with their name, colour and a link that opens the list
- New list for a group or a team: the search in the navigation now finds Nextcloud Teams next to groups, marked with their own icon and name. The list is created, shared and, if you like, made editable in one step. Without the Teams app everything stays as before

### Fixed
- New list for a group: you now get a message when Nextcloud did not actually share the list or did not grant write access, instead of a success message
- The list colours can be picked with the keyboard
- New list for a group or a team: Escape closes the dialog also while you type in a field
- Phones: the navigation closes after creating a list for a group or a team, so the new list is visible
- Phones: messages are no longer cut off at the right edge while the navigation is open
- Long tag names on board cards and in the table end with "…" instead of being cut off
- Read-only tasks no longer show dropdown arrows for the list and the tags in the sidebar
- Read-only tasks show plain values in the table instead of grey boxes
- List view: an empty list or view now says "No open tasks" (or "No tasks" when a search or filter hides everything) instead of showing a blank area
- Links in notes show without angle brackets on the cards of the board
- Underscores in links and file names stay visible on the cards of the board
- Links in notes open the right address if another editor put a backslash before an underscore
- Completed tasks of every list can be opened from collections, not only those of the default list
- Links in notes open in a new tab instead of replacing the app

## 1.9.0 - 2026-12-25

### Thanks
- A big thank you to [@horizoncambodge](https://github.com/horizoncambodge), who built the assignment of tasks to several persons, from the first idea to the notifications and all views ([#6](https://github.com/its-sven/Tasks-Board/pull/6)), and translated Tasks Board into French ([#2](https://github.com/its-sven/Tasks-Board/pull/2), [#5](https://github.com/its-sven/Tasks-Board/pull/5)). The idea to tell the others when someone completes a shared task is theirs as well. Thank you for all the work you put into this release!

### Added
- @-mentions in comments: type @ and pick a person with access to the list (mouse, touch or arrow keys and Enter). The name is highlighted, and the person gets a notification with a link to the task, also without being assigned. Who already hears of the comment gets the mention only. Editing a comment notifies only newly mentioned persons. New notification setting "When someone mentions me in a comment" (on by default). Other apps show the comment as plain text
- Updated translations from the original Tasks app
- Timeline with the keyboard: Tab reaches the rows once, the arrow keys move between them and Enter opens the task. Shift+← and Shift+→ move a bar by a day, S and E change its start and end (with Shift to the earlier day); several presses are saved together, Escape discards them before that. Screen readers hear title, days and changes, and "?" lists the keys
- Preview on the follow-up badge in the list: rest the pointer on it or reach it with the keyboard to see the date and time of the follow-up, the tasks it waits for and the newest comment. Escape closes it; touch devices stay as they are
- French translation of the texts added by Tasks Board: app, collections and notifications
- Assign a task to several persons: in the sidebar, the table and for selected tasks. The task shows under "Assigned to me" and in the filter for each of them, new subtasks take over all of them, and completing it completes it for everyone. Adding or removing a person leaves the others as they are
- Notifications with several persons: each new person hears of the assignment, everyone hears of comments, follow-ups and due dates, and whoever assigned or shares the task hears once when it is completed
- Grouped by person (board rows, list, timeline, dashboard) a task shows under each of its persons and counts once in the totals. On the board, drag a card to the row of another person: only the person it came from is replaced
- Notification setting to turn off "someone else completed a task that is also assigned to me" (on by default)

### Performance
- Boards with more than 200 tasks: dragging a card no longer freezes the page. On such boards cards move without animation
- The dashboard with thousands of tasks opens in about half the time
- Opening the app, the table, the board and ticking off a task are a little faster

### Fixed
- Selecting a range with Shift while grouped by person no longer selects tasks outside of the range
- Reminders with several persons: removing the first person no longer makes the next one miss a reminder or get it a second time
- Completing a subtask together with its main task also removes its old "assigned to you" notifications when nobody has to be told

### Notes
- Tasks Board up to 1.8.0 shows only the first person of a task, and changing the person there removes the others. Update all installations before you assign several persons

## 1.8.0 - 2026-12-23

### Changed
- Sidebar: one clear design for all fields, with icon and name on the left and the value on the right, all on the same lines. Status, priority, progress and dates are on top and dependencies further down. Dates read "Today", "Tomorrow" or the date, "All day" is a switch, empty tags and dependencies take one "+ …" line, and long texts wrap instead of being cut off
- Priority in the sidebar: a slim strip with all values 1 to 9 and "none", one tap saves. Only the chosen value has a colour: red for Important (1–4), yellow for Normal (5), blue for Someday (6–9)
- Progress in the sidebar is a bar you set directly, in steps of 5; other values stay until you move it
- Notes: a tap in the note puts the cursor where you tapped, and that line stays where it is. The editor uses the same font and line spacing as the note
- Phones: the view switcher, the arrow for subtasks and the buttons at the top of the sidebar are bigger to tap, and the table and the timeline show more of the task names
- Much faster with many tasks: opening the app, ticking off, searching and opening a board card. With several lists the first one still shows at once, the others follow together

### Fixed
- When a task was changed somewhere else while you edited it, you are told so and can load the current version. Before, it looked like a network error and trying again never worked. A comment is added to the current version by itself
- The completion date of older tasks is translated ("Completed …")
- After deleting a task, "Undo" is offered in every view, not only in the list
- Deleting a task also deletes its completed subtasks, even when they are hidden
- Completing a repeating task with fixed weekdays moves the start to the right day and keeps the time between start and due date
- Repeating tasks limited to a number of times end after that number
- Repeating tasks with an end date can be completed; after the last date the task stays completed
- When saving, creating, deleting or moving fails, you are told in every view. An unsaved change stays on screen with "Try again" and "Discard changes"; typed text is not lost
- Table: typing a due date no longer saves after the first digit. It is saved with Enter, when you leave the field or pick a day in the calendar; Esc discards it
- Times in another time zone (from other apps) are shown in your own time, not as if they were local, and stay in their zone when changed
- Tasks with a time zone (from other apps): changing or moving their dates no longer writes an invalid time that shifts the task. This also applies when completing a repeating task
- Calendar app: a click on a task no longer opens the Tasks app in a second tab as well
- Notes: plain points in a list with checkboxes show their bullet again
- "1 task changed" and "1 other entry ignored" use the singular, and the names of the smart collections in the settings are no longer cut off

## 1.7.1 - 2026-12-09

### Fixed
- On Nextcloud 34.0.6 and 35.0.3, a Tasks Board notification to someone who uses the Nextcloud mobile app could keep a server process busy at full CPU: the reminder job blocked the background jobs, and assigning, completing or commenting a task did not finish. The cause is a bug in the Notifications app of these two versions, fixed in Nextcloud 34.0.7 and 35.0.4. On these two versions the notifications of Tasks Board no longer link to the task as a whole; the task name in the notification opens it instead, in a new tab

## 1.7.0 - 2026-12-07

### Added
- Comments: write the current state of a task as a comment in the sidebar, below the notes. Comments are kept in the task itself (iCalendar COMMENT with author and time), so other apps show them too; newest first, only the author can change or remove a comment. The assigned person and whoever assigned the task get a notification (can be turned off in the settings). The newest comment shows on the board card (board option), a speech bubble with the number of comments in the list and the table opens them, the table has a column "Last comment" and the timeline shows the newest comment with the bar. Duplicates and tasks from templates start without comments
- Preview when pointing at symbols: rest the mouse on the note, checklist, subtasks, comments, dependency, follow-up, date, person, progress or reminder symbol in the list, on a board card or in the table, and a small window shows the content, for example the whole note (it scrolls) or the subtasks with their state. It closes when you move away, start dragging, scroll or press Esc, opens with the keyboard focus as well and can be switched off in the settings. Not on touch screens
- Tasks from other apps: the status "pending" counts as open, "failed" shows in "Open" with a red mark (list, board, table, sidebar) and stays until you choose another state. Dependencies that other apps store as "depends on" (RFC 9253) show in the sidebar, as chain icon and as a dashed arrow in the timeline; Tasks Board does not move dates along them
- The participation status of the assigned person follows the task (in process, completed, open again), so other apps show how far the person got

### Fixed
- Settings changed in two windows or on two devices no longer overwrite each other: the server merges each change into what is stored
- The reminder job stops after 10 minutes in total and goes on from the task it got to in the next run (`reminders_run_seconds`), so it cannot block the other background jobs on large instances
- Cancelling the import file dialog left an empty file field in the page; a file that could not be imported was reported as unreadable
- The list of people to assign stayed empty after a network error until the page was reloaded
- Live updates: a change in another window could get lost while an update was running, and an older answer from the server could take back a change you had just saved
- In the timeline, pressing on a bar and releasing the mouse button after moving opened its task

### Changed
- Same texts for the date and priority choices in the selection bar, the table and the board
- Internal clean-up: shared helpers for status, priority, dates and opening tasks; the views, the sidebar and the list rows share their code

## 1.6.4 - 2026-12-07

### Fixed
- Long notes could only be scrolled in a small window of the sidebar, below the dates and the assignment that stood still. Now the whole sidebar scrolls in one piece, only the title row stays on top, and the formatting bar of the note editor stays visible while you scroll
- "Show closed" left out the completed tasks of a list once one of its tasks had been opened, until the page was reloaded. Copies of a template could miss its checked-off subtasks for the same reason
- Due and follow-up reminders now disappear as soon as the task is completed, cancelled or deleted, also when this happens in another app
- Overdue is the same everywhere: a task with a due time is overdue from that minute on, an all-day task from the next day on (before, table, timeline and dashboard waited for the next day, the board did not)
- The number of done subtasks is the same in list, board and table; cancelled subtasks do not count, as for the automatic progress
- Board cards, status and follow-up badges now change at the follow-up day or due time without reloading the page
- An action for several selected tasks goes on with the others when one fails and says how many could not be changed. Errors when checking off a task or picking a date in table and board are shown

## 1.6.3 - 2026-12-07

### Fixed
- The hourly reminder job could hang with full CPU load and block the other Nextcloud background jobs; only the first reminder of the day was sent ([#1](https://github.com/its-sven/Tasks-Board/issues/1)). Each task now has a time limit (60 seconds). A task that takes longer stops the run, is named in the log ("Reminders stopped while reading task …") and is skipped until it changes, so the other tasks still get their reminders

### Changed
- The reminder job reads a task only when it changed since the last run and keeps its dates and assigned person in the Nextcloud cache (for example Redis). Whether the assigned person has access to a shared list is checked for that person instead of listing all members of the groups it is shared with
- Reminders can be turned off with `occ config:app:set tasks_board reminders --value=no`, the time limit per task is `reminders_task_seconds`
- The list of sent reminders only keeps the last two days and is loaded only when it is needed

## 1.6.2 - 2026-11-24

### Added
- `occ tasks_board:demo <user> [--people=a,b,c]` creates sample lists with tasks to try Tasks Board: a project with subtasks and dependencies, a website relaunch, office tasks with a follow-up, and templates. All dates are relative to today, tasks are assigned to the given people. Existing lists are never changed: if one of the sample lists exists already, nothing is created
- The [Nextcloud Playground](https://ateeducacion.github.io/nextcloud-playground/?blueprint-url=https://raw.githubusercontent.com/its-sven/Tasks-Board/tasks-board/docs/playground/blueprint.json) opens with these sample lists and three more people

## 1.6.1 - 2026-11-23

### Fixed
- Lists of Deck boards ("Deck: …") disappeared after a few seconds and an open one was closed with the note that it is no longer available. The live update now keeps lists that have no sync token and compares them by the changes of their entries, so changes in Deck show up as well
- When a list was removed, the note and the jump to the start page could also hit another list whose name begins the same (for example "board-3" and "board-31")

## 1.6.0 - 2026-11-22

### Added
- Dependencies between tasks of the same project (subtasks of one main task, or main tasks of one list) in four kinds: finish → start, start → start, finish → finish, start → finish. They are stored in the predecessor as RELATED-TO with RELTYPE (RFC 9253), so other apps that know the standard read them too; apps that do not may show such a link like a main task
  - Timeline: drag from the dot at an end of a bar to another bar (a note says which kind, or why not). Arrows show the dependencies, red when the dates do not fit; click an arrow to change the kind or remove it. Moving a bar moves dependent tasks along as far as needed (with a note). The arrows can be hidden in the timeline options
  - Sidebar: "Dependencies" with "Waits for" and "Then", each with its kind and what it means. Added there, nothing moves; dates that do not fit are marked red
  - List, table and board: a chain icon on tasks that wait for open predecessors, red when the dates do not fit (the status does not change)
- Titles are changed where they are shown: a click on the name in the list or the table edits it right there, with the caret where you clicked (the rest of the row opens the task). F2 and "Rename" in the menu of a task do the same. Enter saves, Esc cancels
- The sidebar shows the whole title over several lines; a click edits it in place, with the caret where you clicked
- Settings: "Lists in the navigation" with a switch for each list

### Changed
- The timeline shows the bell only for real follow-ups (tasks with the waiting tag); a task that waits for its start date has its bar there already
- A duplicated task does not take the dependencies along; tasks created from a template keep the dependencies between each other
- Translations from Nextcloud Tasks

### Fixed
- The filters of the overview (lists, people, tags) only offered the first two entries

## 1.5.0 - 2026-11-13

### Added
- Hide lists: "Hide list" in the menu of a list, for example for calendars that can hold tasks but are only used for appointments. Hidden lists are folded at the bottom of the navigation ("Hidden lists"), where they can be opened and shown again. Their tasks are left out of the collections, the overview, the Nextcloud dashboard widget and the list choices; the list itself still shows them. The setting is per person, the lists themselves do not change
- Timeline: columns next to the task name for start, due, status, progress and person, chosen in the timeline options (progress and person as before)
- Timeline: rows grouped by list (in collections) or by person; a group can be folded and shows the span of its tasks
- Timeline: drag across the days on the row of a task without dates to set its start and due date (one day sets the due date only)
- Timeline: drag the bell to move the follow-up date (not before today); start and due date stay

### Changed
- Translations from Nextcloud Tasks

## 1.4.0 - 2026-11-03

### Added
- Overview: the list "Next follow-ups" shows the waiting tasks whose follow-up date comes in the next 14 days
- Timeline: waiting tasks are striped and a bell marks the follow-up date (red once it is reached); tasks that only have a follow-up date are shown as well

### Changed
- The follow-up date is now a reminder in the task (8 o'clock on that day) instead of its start date. Start and due date stay the plan, also on the timeline, and other apps, for example on the phone, remind you on that day. In the sidebar it is listed under "Reminders" as "Follow-up: …" and can be moved or removed there
- Tasks that waited before keep their follow-up date: without the reminder the start date counts as before. When a new follow-up date is set for such a task, the date moves into the reminder and the start date is removed (the dialog says so)
- New tasks in the collections "Waiting" and "Follow-up due" get the reminder instead of a start date
- The table has separate columns "Start" and "Follow-up"; a click on the follow-up date opens the dialog. New columns appear next to the column they follow by default
- "Current" leaves out a waiting task until its follow-up date and shows it again on that day, even if its planned start is later
- Ending waiting keeps a planned start; with "Tasks that start in the future are waiting" switched on, a start in the future moves to today instead of being removed

### Fixed
- With "Tasks that start in the future are waiting" switched off, moving a task with a planned start in the future on the board removed its start date

## 1.3.0 - 2026-11-02

### Added
- New view **Timeline**: main tasks and their subtasks as bars from the start to the due date, in lists and collections. Drag a bar to move it (a main task takes its subtasks along), drag its ends to change the start or the due date. A task with only one date is a point, a main task without dates spans its subtasks, a subtask outside its main task is marked. Scale week, month or quarter, colour by list, person or status, tasks without dates and single projects can be hidden. On phones the timeline is only shown
- Setting "Tasks that start in the future are waiting" (on by default, as before): switched off, only the waiting tag makes a task wait and a start date only plans it

### Changed
- On the board, a click on a card opens its subtasks while the task is open in the sidebar, like in the list and the table; opened with the arrow, they stay open

## 1.2.2 - 2026-11-02

### Added
- A click on a task in the Calendar app opens it in Tasks Board instead of the Tasks app, also when the Tasks app is enabled. It can be switched off in the settings ("Open tasks from the Calendar app in Tasks Board")

### Fixed
- Live updates no longer compare calendars that only contain events, so a changed appointment does not cause requests anymore

## 1.2.1 - 2026-10-29

### Changed
- A click on a closed main task opens its subtasks while the task is open in the sidebar, in the list and in the table. They close again when another task is opened or the sidebar is closed; opened with the arrow, they stay open as before. The arrow closes them again right away

## 1.2.0 - 2026-10-27

### Added
- One button in the header opens the subtasks of all tasks shown, or closes them all once they are all open, in the list and in the table (main tasks as rows). It is not shown on the board and in lists without subtasks, and it is inactive while searching
- Lists that were created elsewhere or shared with you show up without reloading, and lists that were deleted or are no longer shared with you disappear (with a note if the list was open)
- If the Nextcloud app Client Push (notify_push) is installed, changes in shared lists show up right away when the server reports them, not only with the next comparison every 30 seconds
- The button for completed and cancelled tasks is also in the collection "Week": the tasks completed in the last 14 days are listed below the days

### Changed
- "Open all" and "Close all" moved from the view options and the table settings to the new button
- On phones the title of a task gets the full width: date, person, progress and the other icons are shown below it, menu and star stay at the top right

### Fixed
- The arrow in front of a task in the list was a few pixels lower than the checkbox and the title
- The server logged an error for the address `/api/v1/settings` of the app
- Updates from Nextcloud Tasks (translations, dependencies)

## 1.1.1 - 2026-10-23

### Fixed
- The button for completed and cancelled tasks was missing in the list view of the collections (All, Current, Important, Today, Assigned to me). There it now shows the tasks closed in the last 14 days, like the board and the table
- Completed subtasks follow the button as well (list and board cards); the menu entry "Hide closed subtasks" of a task is only offered while completed tasks are shown
- Closed tasks of the template list no longer appear in the collections

## 1.1.0 - 2026-10-23

### Added
- Live updates: changes by other people, from other windows and from CalDAV clients show up without reloading (WebDAV sync every 30 seconds while the page is visible, right away when the window gets the focus, and immediately between tabs of the same browser). A task that is being edited is updated as soon as you leave the field
- New list for a group: creates a list and shares it with a group in one step, with or without edit rights
- Import of tasks from an iCalendar file (.ics) in the menu of a list, for example the export of another list. All properties are kept (person, tags, subtasks, order, reminders); tasks that are already in the list are skipped
- Table as a tree: main tasks with an arrow and their subtasks indented below them, over several levels. Each level opens on its own, the table settings have "Open all" and "Close all", and while searching or filtering the way to the matches is open
- Order of the dashboard and the collections in the navigation: drag them, or use the arrows in the settings
- One button in the header shows or hides completed and cancelled tasks in list, board and table, for each person. Switching it on loads the completed tasks of the shown lists

### Changed
- The status in the sidebar has the five states of the board: Open, In progress, Waiting (asks for the follow-up date), Done and Cancelled
- The collection "Completed" is called "Done" (German "Erledigt")
- Tag menus (sidebar, dashboard filters, multi-select) stay open, so several tags can be picked one after the other
- With completed tasks hidden the board keeps the Done column, tasks can still be dropped there; the Cancelled column appears together with the completed tasks
- The new button replaces the options "Show cancelled tasks" (board) and "Show completed and cancelled tasks" (table) and the buttons that loaded completed tasks

### Fixed
- The follow-up dialog closes with Escape
- Icons of the collections "Assigned to me", "Follow-up due" and "Waiting" in the settings

## 1.0.1 - 2026-10-23

### Fixed
- Links without `/index.php/` (for example `https://cloud.example.com/apps/tasks_board/…`) showed an empty page on servers that serve such addresses but do not report pretty URLs as active

## 1.0.0 - 2026-10-22

First release of Tasks Board, a fork of Nextcloud Tasks 0.18.1 (main branch of 2026-10-22). The entries below list the changes compared to Nextcloud Tasks; the older entries are the history of Nextcloud Tasks.

### Added
- Board (Kanban) with the columns Open, In progress, Waiting, Done and optionally Cancelled, rows per priority, list, main task, tag or person, cards or main tasks only, order by hand, subtasks on the card
- Table view with columns to show, hide, move and sort, changes right in the cells (status, priority, person, due date) and rows for main tasks or all tasks
- Dashboard with tiles, state ring, distribution per person, list, project, priority and tag, history of 12 weeks, tasks that need attention and filters for lists, project, persons and tags
- Assign a task to a person with access to the list (stored as ATTENDEE with SCHEDULE-AGENT=CLIENT), collection "Assigned to me", filter, sorting, grouping and board rows by person
- Waiting tasks and follow-ups: collections "Waiting" and "Follow-up due", dialog for the follow-up date; the waiting tag can be set by administrators (default `wartet` on German instances, `waiting` otherwise)
- Notifications when a task is assigned, when an assigned task is completed, when a follow-up date is reached and when a task is due today, each with its own switch
- Templates: a template list ("Templates" or "Vorlagen", or chosen in the settings) and "Create from template" with all subtasks
- Fixed tag list for everyone, maintained by administrators; other tags are marked as not in the list
- Multi-select in list, board and table with actions for all selected tasks
- Keyboard shortcuts with an overview (`?`)
- Sort orders status, progress, person, list and main task, a separate order for subtasks, grouping in the list view by status, tag or priority
- Automatic progress of main tasks from their subtasks; new subtasks take over priority, tags and person of the main task
- Notes editor with a Markdown toolbar, preview and checklists that can be ticked off directly
- Choice of the target list when a task is added in a collection
- List as cards or compact rows, collapsible subtasks, view options, sidebar sections with "More fields"
- Navigation and sidebar can be resized and collapse when dragged very narrow
- Own app icon

### Changed
- Own app id `tasks_board` and namespace `OCA\TasksBoard`, so the app runs side by side with Nextcloud Tasks on the same CalDAV task lists
- Modern, compact look; the dark theme is a little lighter inside the app
- The note is always shown below the details in the sidebar instead of in its own tab
- New tasks get the status "Needs action"
- The dashboard widget and the Talk action carry "(Tasks Board)" in their name

## 0.18.1 - 2026-06-29

### Fixed
- fix(TaskBody): show due date instead of start date in task list #3190
- fix: handle special keys only when IME is not compositing #3189

## 0.18.0 - 2026-06-22

### Added
- Repeating Tasks #34
- Task duplication #264

### Changed
- Updated translations
- Updated dependencies

### Fixed
- Use proper trailing button icon for textfields #3053
- Keep note rendering consistent with editor #3066
- Set position sticky for header bar #3105
- add DOMPurify and limit note render size #3132

## 0.17.1 - 2025-11-09

### Fixed
- Show users in sharing search bar #2971

## 0.17.0 - 2025-10-22

### Added
- Allow to add reminders #154
- Allow editing completion date #2686
- Enable sorting by tags #2658
- Require caldav backend #2621

### Changed
- Remove unused dependency #2707
- Updated translations
- Updated dependencies

### Fixed
- No need to include CSS chunks separately #2667 #2767
- Trash bin with fullday event can be opened again #2784
- Don't close sidebar when clicking outside #2785
- Correctly open task from dashboard #2881


## 0.16.1 - 2024-08-18

### Added
- Display error dialog to user when creating calendar for new list fails #2607

### Changed
- Updated translations
- Updated dependencies

### Fixed
- Fix selecting color when creating list #2635
- Fix selecting all-day and wrong time zone #2636
- Correctly handle timezone of created, modified and complete dates #2638
- Bring back titles in sidebar #2639
- Fix `this.$refs.menuButton is null` error #2634

## 0.16.0 - 2024-05-08

This version of Tasks is only compatible with Nextcloud server 28 and newer.

### Breaking
- Hard-links to tasks or lists have changed, because the app now uses router web history instead of web hash history mode #2480

### Added
- Implement bulk task creation #2273
- Extract tags from task summary #2425
- Implement filtering by tags #2427
- Allow to clear global search in filter menu #2431
- Show link to Deck for deck cards #2436
- Show start date as label in task body #2438
- Implement sorting trash bin items #2440
- Implement setting task location #2442
- Implement setting task URL #2443 

### Changed
- Migrate the app to vue 3 #1971
- Use router web history instead of web hash history mode #2480
- Unify style of tags in task body with sidebar #2426
- Use circular progress bar instead of linear bar #2464
- Treat tasks with `STATUS:COMPLETED` as completed #2429
- Use `TagMultiple` icon consistently #2432
- Sort tags in dropdown alphabetically #2433
- Use `NcButton` component to toggle completed tasks visibility #2434
- Update issue templates #2363
- Migrate from webpack to vite #2321
- Migrate from jest to vitest #2409
- Updated translations
- Updated dependencies

### Fixed
- Correctly handle timezones #2446
- Fix missing tasks icon in talk app #2364
- Do not use the router in the store #2362
- Don't set percent to `0` for `NEEDS-ACTION` #2365
- Correctly show task body corners when tasks are hidden #2430
- Correctly translate the loading completed tooltip #2435
- Don't show empty category for empty `CATEGORIES` param #2437
- Use `NcDateTime` to show time in trashbin #2439
- Show correct calendar weeks in date picker #2366
- Show completed button label correctly #2558
- Remove margin from link in task body summary #2559

## 0.15.0 - 2023-05-16

This version of Tasks is only compatible with Nextcloud server 25 and newer.

### Added
- Adjust style for Nextcloud 25 and above #2166 #2168
- Use `NcTextField` for task create input, show submit button on the right #2226 

### Changed
- Adjust task list sharing interface #2219
- Sort tasks by priority before sorting alphabetically #2210
- Migrate from `NcMultiselect` to `NcSelect` #2193 #2197 #2217
- Code cleanup #2192 #2218 #2254

### Fixed
- Fix closing tag list after selection #1796
- Don't occlude sort order dropdown by sidebar #2227 
- Correctly import `NcProgressBar` #2187
- Fix Tasks icon color in Dashboard widget #2186
- Fix markdown checkbox style #2206
- Show notes equally in editing and preview mode #2209
- Fix inconsistent property `X-ALT-DESC` #2240
- Fix TaskStatusDisplay #2256

## 0.14.5 - 2022-10-19

### Added
- Compatibility with Nextcloud server 25 #2114
- Allow to double click task title or notes icon to edit title and notes in AppSidebar #2112

### Changed
- User border-radius-large for task body #2104
- Indicate tasks with future start date #1998
- Update to nextcloud/vue@6 #2127
- Use `NcTextfield` for new calendar name input #2086
- Use `NcProgressBar` instead of HTML progress #2082
- Use `CounterBubble` instead of `NcAppNavigationCounter` #2081
- Use nextcloud/vue buttons #1820
- Migrate to DashboardWidget from nextcloud/vue #1985
- Adjust server versions to test PHP code for #2073 
- Updated translations
- Updated dependencies
- Code cleanup #1963 #1964 #1974 #1975 #2016 #2113

### Fixed
- Check that taskUri is defined before searching #1973
- Fix sharing tooltip #2090
- Fix talk integration #1999
- Fix the task status display animation #1979
- Don't show dashboard actions for read-only tasks #2017

## 0.14.4 - 2022-03-19

### Fixed
- Don't open sidebar when completing task #1948

## 0.14.3 - 2022-03-18

### Added
- Allow to complete tasks from the Dashboard #1790
- Allow to empty the trash bin #1802

### Changed
- Increase size of load all completed tasks button #1777
- Always show sharing icon for shared lists #1877
- Adjust material design icon size to 20 #1789
- Use material design checkboxes #1933
- Rename download to export #1941
- Updated translations
- Updated dependencies
- Code cleanup #1763 #1775 #1795 #1804 #1814 #1837 #1871 #1887 #1914

### Fixed
- Confirm slider value by pressing enter #1769
- Don't reset date when setting time with keyboard #1819
- Use material design icon for group avatar #1762
- Fix calendar picker style in dashboard #1764
- Fix sort order direction icon position #1815
- Fix undefined Tasks version when creating a task from Dashboard or Talk #1797
- Track calendars by url in Multiselect #1872
- Don't break trash bin if calendar is undefined #1873
- Load all calendars for trash bin #1943
- Fix locale en_SG #1938
- Correctly show untitled items in trash bin #1876
- Correctly align plus icon in task input field #1895

## 0.14.2 - 2021-08-29

### Added
- Show created, modified and completed date in AppSidebar subtitle tooltip #1746

### Changed
- Updated translations
- Updated dependencies

### Fixed
- Send correct content type for PUT requests https://github.com/nextcloud/cdav-library/issues/539

## 0.14.1 - 2021-08-02

### Added
- Restore ancestors and children when restoring a task #1728
- Show task title in appsidebar title tooltip #1702
- Open notes tab in appsidebar on notes icon click #1703
- Allow to add task from dashboard #1688
- Improve task creation dialog styling #1709
- Add plus icon to task input field #1705

### Changed
- Don't show trash bin header while loading or empty #1720
- Code cleanup #1690 #1706 #1735

### Fixed
- Don't overwrite title if navigating while editing #1716
- Fix task creation from talk message #1708
- Properly decode sharee name in sharee search #1734
- Correctly align settings label #1719
- Use correct icon for dark theme dashboard #1718

## 0.14.0 - 2021-07-18

### Added
- Completely new AppSidebar using Nextcloud style #1030
- Added GUI for the trash bin #1675
- Dashboard widget #1641
- Allow to create tasks from Talk messages #1649
- Show week number in date picker #1556
- Allow to download/export a single task #103
- Add link to calendar for tasks with due date #803

### Changed
- Treat cancelled tasks as completed #1553
- Allow to remove status property #1510
- Move task delete action into dropdown menu #1328
- Adjust the app-navigation-toggle alignment #1668
- Rename categories to tags #1526
- Require Nextcloud server v20 or newer #1655
- Use NPM7 and simplify build configuration #1638
- Use Codecov action instead of bash uploader #1594
- Updated translations
- Updated dependencies

### Fixed
- Correctly show sunday column in Datepicker #935
- Fix moving tasks between calendars #1581

## 0.13.6 - 2020-11-11

### Added
- Updated translations
- Updated dependencies

### Fixed
- Only moved dragged task #1329 #1330

## 0.13.5 - 2020-10-20

### Added
- Reduce subtasks container padding on mobile #1250 #1280
- Updated translations
- Updated dependencies

### Fixed
- Fix opening calendar edit input #1276 #1283
- Improve sorting calendars on mobile #1278 #1285
- Improve calendar deletion wording #1279 #1290
- Fix hide-subtasks popover icon #1282 #1284
- Fix task sort-order icons on dark theme #1288 #1289 
- Fix webpack5 build #1286
- Remove unused component #1277 #1281
- Fix stylelint #1304

## 0.13.4 - 2020-10-11

### Added
- Allow to adjust the calendar order #15 #1155
- Adjust app to unified search of Nextcloud 20 #1202 #1226
- Updated translations
- Updated dependencies

### Fixed
- Fix failing SCSS compilation #1251 #1262
- Improve calculating new task sort order #1169
- Better indicate dropping on empty completed list #1170
- Fix actions menus #1225

## 0.13.3 - 2020-07-30

### Added
- Update the design of the task list #1136
- Updated translations
- Updated dependencies

### Fixed
- Fix double escaping of calendar names, needs NC 18.0.5 or 19.0.1 onwards #1123
- Allow dragging to parent tasks which have their subtasks hidden #1150
- Fix opacity of completed tasks dropdown menu #1136 #1145
- Fix Internal Server Error when not logged in #1138
- Fix unused import of css file #1125
- Add SCSS stylelint, fix SCSS style issues #1139 #1144

## 0.13.2 - 2020-07-13

### Added
- Show completed date in task body #1078
- Updated translations
- Updated dependencies

### Fixed
- Don't close task details when selecting sort order #1046
- Properly handle multiple categories properties #1114
- Add comments for translators fd01755acb939d1cf4f07c2291e353845172af6d

## 0.13.1 - 2020-05-15

### Added
- Only open details view for new tasks if there is enough space #1037 #1039
- Update screenshot #1041
- Updated translations

### Fixed
- Various style fixes for Tasks on mobile #1036
- Fix overflowing section in right sidebar #1040

## 0.13.0 - 2020-05-11

### Added
- Implement manual sorting of tasks #237
- Allow sharing with circles #995
- Propose categories of all available tasks #998
- Remember last view #989
- Make task input field stick to the top #1027
- Allow to close left sidebar on desktop #965
- Show due time in task body on large screens #992
- Show calendar color in front of calendar name in task list #1013
- Adjust task-body hover and active background-color to new Nextcloud standard #1014
- Use initial state api #987
- Updated translations
- Updated dependencies
- Code cleanup #990 #1015

## 0.12.2 - 2020-04-27

### Added
- Updated translations
- Updated dependencies
- Update Github actions #939, #952, #958
- Code cleanup #974

### Fixed
- Don't show subscriptions anymore #942
- Fix interpreting RELTYPE=CHILD/SIBLING as parent relation #972
- Don't cut off task title in task body #917
- Don't use deprecated globals #953, #963

## 0.12.1 - 2020-03-08

### Fixed
- Don't break the app by subscribed calendars #911

## 0.12.0 - 2020-03-08

### Added
- Properly show all tasks matching a collection (including subtasks) #83 #431
- Implement pinning a task, works with [OpenTasks](https://github.com/dmfs/opentasks) #695
- Allow to set task status #655
- Save last value of all-day setting and apply to new dates #657
- Load tasks from server if not found locally #608
- Adjust sort-order dropdown style #736
- Navigate to newly created calendar after creation #825
- Allow strike-through and italic in notes field #682 #702
- Use new icons for start and due date in details view #865
- Show user avatars for shared lists and in share view #862
- Move task body actions into dropdown #866
- Move to Github actions #844
- Move app-navigation to vue-components #818
- Remove padding on content area for small screens #900
- Updated translations
- Updated dependencies
- Code cleanup #632 #696 #698 #712 #713 #721 #722 #723 #843 #846 #853 #868

### Fixed
- Regression: Don't open detail view when toggling completed state #681
- Prevent editing non-public tasks in lists shared with me #862
- Prevent moving non-public tasks to lists shared with me #902
- Increase size of clickable area to 44x44 px to follow Nextcloud standard #734 #735
- Fix color of checked checkboxes in dark mode #679
- Fix error when clicking successful sync status #699
- Prevent adding a sharee twice #782
- Set primary color on default calendar creation #839
- Fix issues with very long task titles #840
- Prevent read-only calendars as default calendar #841
- Hide superfluous scrollbar in task list #842
- Better handle calendars without assigned color #904

## 0.11.3 - 2019-09-17

### Added
- Updated translations
- Updated dependencies

### Fixed
- Minor design fix for checkboxes on Nextcloud 16 #605
- Fix scrolling on Android #613

## 0.11.2 - 2019-09-10
### Added
- Support for Nextcloud 17 #579
- Adjust checkbox design to match overall Nextcloud style #572
- Rework task item layout #598
- Updated translations
- Updated dependencies

### Fixed
- Fix problems with Chrome 77 #593
- Don't show raw JSON when adding categories #416
- Only show toggle-all-day checkbox when a date is set #576
- Fix the key in `v-for` for tasks #578
- Slightly reduced the bundlesize #571
- Properly scope instance properties #586
- Use built-in replace functionality for translations #591
- Remove legacy code #600

## 0.11.1 - 2019-08-08
### Added
- Add possibility to drop tasks on calendars and collections in left sidebar #399
- Updated translations
- Updated dependencies
- Added unit- and integration tests for PHP code #511

### Fixed
- Enable showing calendars with percent-encoded characters in their URI #480
- Fix double-encoded calendar names and task name placeholders #486
- Correctly handle tasks in read-only calendars #523, #529

## 0.11.0 - 2019-06-25
### Added
- Implement sharing task lists with other users #410
- Allow to delete all completed (root) tasks #414
- Allow to select a privacy classification for a task #412
- Updated preview screenshot for appstore #413
- Updated translations

### Fixed
- Regression: Open a new task after its creation #397
- Regression: Always show subtasks when task is open in details view #422
- Regression: Fix editing task properties in details view #405
- Fix scrolling task lists on mobile #421
- Better drag and drop experience #425
- Percentage complete value not visible in Chrome #411
- Better compatibility with MS Edge #401

## 0.10.1 - 2019-05-10
### Added
- Updated translations

### Fixed
- Correctly handle all numeric UIDs #394

## 0.10.0 - 2019-05-08
The front end of the app was completely rewritten in Vue.js.

### Added
- Move the app to Vue.js #194 which should speedup the app #27
- Add support for dark theme #218
- Sort tasks by last-modified, created or completed date #183, #313
- Sort calendar list alphabetically #152
- Implement colorpicker for list color selection #110
- Allow to change list of a task in details view #97
- Markdown support for task notes field #76
- Display dates according to the locale #45
- Allow to chose a default list #26
- Add synchronisation indicator showing the state of saving a task
- Show last-modified, created and completed date in details view footer
- Updated translations

### Fixed
- Fix drag and drop #78
- No glitching on app load #160
- Fix invalid priority date #180
- Fix saving due date after task creation #167
- Fix date input format #21
- Fix creating lists withouth latin characters #148

## 0.9.8 - 2018-11-21
### Fixed
- Fixed smart collections usability on Chrome #77
- Adjust calendar delete confirmation text #196
- Improve highlight of selected task #104
- Fix client-side search #22

## 0.9.7 - 2018-09-06
### Fixed
- Compatiblity with Nextcloud 14
- Fix creation of new list on mobile

## 0.9.6 - 2018-02-07
### Fixed
- Compatiblity with Nextcloud 13
- Visual fixes and cleaned up icons

## 0.9.5 - 2017-03-02
### Fixed
- Show category delete icon again #31
- Update readme #36, #61
- Adjust app-navigation-entry menu for NC 11.0.2+ #52, #53, #54
- Improve app-sidebar to better work with other apps #59

## 0.9.4 - 2016-12-14
### Added
- Compatible with Nextcloud 11
- Allow all-day tasks @korelstar
- Open detail view after a new task is created @korelstar
- Add a confirmation dialog before deleting a calendar
- Allow to hide completed subtasks

### Fixed
- Fix ordering of tasks @korelstar
- Fix creation of important, due and current tasks

## 0.9.3 - 2016-08-11
### Added
- Enable changing color of calendars
- Show CalDAV-Url
- Download calendars as ics files
- Style improvements

### Fixed
- Fix favicon
- Update last-modified and dtstamp property on task edit

## 0.9.2 - 2016-07-26
### Added
- add a valid certificate for app signing

### Fixed
- fix calendar color with alpha value
- fix loading of completed tasks
- small style fixes

## 0.9.1 - 2016-05-25
### Fixed
- don't break global owncloud search
- small style improvements

## 0.9 - 2016-05-18
### Added
- Nearly complete rewrite for oC9 support
- Tasks is now a CalDAV client and uses the CalDAV server built into oC core
- It is a Standalone app now!
- Reminder, Comments and Search is not yet implemented, this will come with the next releases
- parse links in title, notes and comments
- temporally show subtasks when parent task is opened

## 0.8.1 - 2015-11-21
### Added
- increase compatible version for oC8.2

## 0.8 - 2015-09-10
### Added
- implement support for subtasks (click on the plus icon to add a subtask or drag and drop a task)
- reworked drag and drop support (change lists and make tasks a subtask)
- faster app loading
- custom favicon
- improved backend code

### Fixed
- several style improvements and fixes
- fixed search

## 0.7.1 - 2015-07-10
### Fixed
- fix update script

## 0.7 - 2015-07-09
### Added
- requires oC8.1
- supports categories
- supports finer priorities
- adapts to owncloud look

### Fixed
- fixes problems with escaping of commata and semicolons

## 0.6 - 2015-04-07
### Added
- works with oC8
- implement global oc search box

### Fixed
- fix problems with other task clients ("Mirakel" and "eM Client")
- fix problems with reminder
- fix problems with comments in the TaskSync Android App

## 0.5 - 2014-11-10
### Added
- rename the app to "tasks"
- only load last five completed tasks per list (load remaining ones by user request)
- URLs and emails in notes are parsed as clickable links
- show list name in week view
- start and due date are considered for showing up in today, week and current view
- various new languages (french, portuguese, italian, japanese, german, russian and many more), better translation in general

### Fixed
- due and start date can be deleted again
- various other bugfixes

## 0.4.1 - 2014-07-26
### Added
- responsive design for oC7

### Fixed
- bugfixes

## 0.4 - 2014-07-22
### Added
- enable commenting for tasks

### Fixed
- smaller style fixes

## 0.3 - 2014-07-16
### Added
- set percent completed for each task
- option to automatical/hide/show smart collections
- chose first day of week

### Fixed
- various bug fixes

## 0.2 - 2014-05-06
### Added
- new design
- implemented setting of reminders
- new collection view for current tasks
- show color of calendar in list view
- removed dependence of the appframework app
