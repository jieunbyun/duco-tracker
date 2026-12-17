<script lang="ts">
  import { loadTaxonomy } from "../lib/data";
  import type { Taxonomy } from "../lib/data";
  import { PACE_DAYS } from "../lib/horizon";

  let tax = $state<Taxonomy | null>(null);
  loadTaxonomy().then((t) => (tax = t)).catch(() => {});
  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
</script>

<section class="help">
  <span class="eyebrow">Help</span>
  <h1>How the tracker works</h1>

  <p class="muted">Your data: <em>Planning › Your data</em> exports everything in the app as one file for OneDrive.</p>

  <p class="lede">
    Time is organised the way the yearly allocation is:
    <strong>area</strong> (Research, Teaching, Admin, Outreach) › <strong>category</strong>
    (Supervision, Publications, Email…) › <strong>project</strong> › <strong>milestone</strong>.
    Each category is routine, project-based, mixed, miscellaneous or email, which decides how it is planned.
  </p>

  <h2>The views</h2>
  <dl>
    <dt>Week</dt>
    <dd>
      Log time and plan a chosen week, in one place. <em>+ Log</em> (top, or under any day) records a session
      against a category, and optionally a project and milestone — new ones can be created on the spot — by start
      and end times (an end of 00:00 means midnight) or by minutes. It starts where that day's last entry ended.
      Click a logged entry on a day to edit, delete, copy it to another date, or turn it into a CV achievement.
      At the top, <em>Logged</em> shows the week's hours so far as a share of the plan — logged plus what is still to
      do: the cards not yet logged (a to-do's card holding what is left of it) and the must-dos' hours left — and of
      your weekly target.
      <em>+ From milestones</em> lists the milestones whose dates fall in the week (and any overdue), each with this
      week's share of its remaining hours — spread evenly to its due date, as in Planning — and turns the ones you tick
      into to-dos linked to the milestone, its project and category; overdue and due-this-week ones are pre-ticked,
      unless the milestone already has an open to-do this week (named in the list; you can still add another).
      <em>Done</em> on a milestone there marks it done at once, as in Planning (<em>Reopen</em> takes it back);
      click a milestone's name to go to it in Planning, and <em>← Back to + From milestones</em> there (or the
      browser's Back) brings the window back, with any changes made in Planning. What you tick, type and choose
      there is remembered in this browser until you add them: closed by accident or after a reload, the window opens
      again for that week as you left it.
      <em>To think about</em>, at the end of the to-do list, holds ideas jotted down as they come — a conference
      title, an angle to explore: not tied to a week and never counted as planned time. A web address pasted into an
      idea or its notes shows as a short underlined “link”. Ideas are listed oldest first; drag the ⠿ handle (or
      press ↑ ↓ on it) to rearrange them. Develop one with <em>+ Note</em> — as many notes as you like, each dated,
      listed under it. Click an idea or a note to edit it. Turn an idea into a to-do, mark it done once thought
      through, or delete it. Cancel leaves it struck through in the week on screen and hides it in later weeks.
      Restore brings it back to later weeks.
      <em>Keep in mind</em>, under Reminders, holds notes on what to have in mind — a deadline coming, who is
      away, what matters most — each with the day it was written at its front. <em>+ Note</em> adds one; it shows
      in the week on screen and every later week, until you archive it. Click one to change it: it is saved as you
      type (and kept on this device meanwhile), Esc or Ctrl+Enter closes it, and one round of writing is one Undo.
      <em>Archive</em> leaves it greyed in the week on screen and gone from later ones; <em>Restore</em> brings it
      back. ✕ deletes one, as does emptying it. Yours alone. Needs <code>0092_week_note.sql</code> and
      <code>0093_week_note_list.sql</code>.
      <em>Meetings</em> have a day and clock times (add them by hand, repeat weekly, or import
      invites from an <code>.ics</code> file). <em>To-dos</em> belong to the week and can be planned onto one or
      more days; mark them must-do or flexible. A web address in a to-do's note shows as a short
      “link”; click the note (or its <em>Edit</em>) to change it. An existing to-do or meeting also takes dated <em>comments</em>, as a Logbook action does: type one in its window and press Enter (it is saved at once, without Save); click one to change or delete it, and drag its ⠿ handle (or press ↑ ↓ on it) to put them in your own order (new ones go on top; needs <code>0073_note_order.sql</code>). The list shows 💬 and how many. Once a to-do is on a day it shows on the calendar only, and the list
      below keeps the ones not yet placed. Once its days are logged it is back on the list (its days marked ✓)
      until you tick it done. <em>✓ Log</em> on a card opens the log form already filled in and
      ties the logged time back to the plan. Unfinished to-dos do not move to the next week by themselves:
      <em>↪ Carry forward unfinished to-dos…</em> (under the calendar) lists the open ones filed before the week they
      go into — the week on screen, or the week after it, to send this week's leftovers on — and the ones you tick are
      filed there; a day planned for one before that week and never logged is cancelled, struck through, so its hours
      move with it. To take one off that list without bringing it, <em>Mark done</em> it, or <em>Drop</em> it: it
      stays where it is, open — neither done nor cancelled — and is no longer offered, but is listed under
      <em>Dropped</em> at the foot of the list, where you can still tick it to bring it forward, or <em>Put back</em>
      to have it offered again; moving it to another week offers it again too. Marking a to-do done marks only the
      to-do: a milestone or project it is linked to stays open until you mark it done itself — with <em>✔ milestone</em> and <em>✔ project</em> on the to-do in the list (or in its card's menu on the calendar), shown dark once done; click again to reopen. Cancel keeps a to-do in the list, struck
      through and restorable; Delete removes it. A red edge marks a planned day that has passed without being logged.
      <em>Small tasks / deadlines</em>, at the foot of each day, have no hours: type one into
      <em>+ task / deadline</em> and press Enter. Tick it when it's done. <em>Cancel task</em> keeps it on the day,
      struck through and marked ⊘. Use <em>Restore task</em> to undo the cancellation. Click or tap the
      task name to rename it. Right-click the name or use the ⋯ button beside it to open the task menu.
      From there you can move it to the day before, the day after or any date, delete it, or
      <em>Add link…</em> — any web address, such as an email in Outlook on the web (… › Share › Copy link), a
      document or a form; 🔗 beside the task then opens it in a new tab. <em>☐ Tidy-up</em> in the same menu ticks a
      task as a tidy-up, shown in green (tick it again to undo). Drag a task's ⠿ handle (or press ↑ ↓ on it) to
      reorder a day's tasks. A long one wraps to two lines (hover for all
      of it). They are never counted as planned or logged time.
      <em>↻ Repeat…</em> in a task's menu makes it repeat from its day: every month on that date, every year on it, or
      every year on its date in the (Korean) lunar calendar — the dialog shows the next few. Each date then appears as an
      ordinary small task, marked ↻, when you first look at its week or month; tick, move, rename or delete it on its
      own (deleting one leaves the series going). A day a month lacks goes on its last: the 31st on the 30th, 29 February
      on the 28th, a lunar 30th on the 29th; a lunar date keeps to the regular month, not a leap month.
      <em>Stop repeating after this one</em>, in the menu of any task of a series, ends it there; <em>Stop</em> in
      <em>↻ Repeating</em>, beside the Week / Month switch, ends it today. Either way the tasks before stay, and later
      ones not yet ticked are taken off.
      <em>+ Follow-on…</em> in a task's menu adds another small task that goes with it — its own name, on the same day
      or another (say, “Chase a reply” a week after “Send the form”). ← and → beside them go from one to the other, in
      whatever week. A follow-on's follow-on (and any later one) shows, under its name, the whole line before it from
      the first, each one a click away; the menu and the ← tooltip list it too. Move either and the others move by as many days, unless they are ticked. Deleting one in the middle
      joins the one after to the one before; <em>Unlink from the one before</em> undoes a link.
      <em>Month · small tasks</em>, above the days, swaps the week for a month of them alone — ‹ › for other months,
      each day's list scrolling in its box, and all of them working as in the week; on a phone the month is a list of
      its days, opened at today. <em>Week</em> brings the days back; the choice is remembered in this browser.
      Click or right-click a meeting or duty on the calendar for its actions: log time, mark the to-do done (or
      reopen it), or edit it. <em>Move… ›</em> opens the moves: a day before, a day after, or <em>Move to a date…</em>,
      which takes it to any day, in this week or another — a to-do with no other day planned goes along to that week.
      <em>Cancel / change status… ›</em> opens the rest: cancel the day (it stays on its day, struck through and
      restorable, as a record of what was planned) or the whole to-do, take it off the calendar (for a meeting, delete
      it), delete the to-do, or mark it tentative; <em>‹ Back</em> returns to the whole menu. <em>Open in Logbook ›</em>, on a card with a project, shows that project's actions in the
      Logbook at its milestone; <em>← Back to Week</em> there (or the browser's Back) returns to the same week.
      Moving a card onto a day that already has the same to-do merges them into one card with the hours added.
      To put a day's duties in your own order, drag a card's ⠿ handle up or down (or press ↑ ↓ on it); meetings
      keep to their times, and a duty newly planned or moved onto the day goes at the end.
      <em>Plan across days…</em> (on a duty's menu, or in the to-do list) lets you tick several days and give the
      total hours, which are split evenly over them; each card then shows its share.
      A logged day keeps what was logged; the days still to do share what is left of the to-do's total. So they
      follow the total when you change it, grow when a day comes in under its plan, and shrink when one runs over.
      A card also says how much of the whole to-do is left (its total, or its days' hours without one, less all
      that is logged) — <em>4 h left</em>, or <em>0.5 h over</em> — unless that is just the card's own hours; in the
      to-do list it follows what is logged.
      A day that passes without being logged hands its hours on to the days still to come (its card says so); only
      when none is left does it keep them. If no day is left to take the rest, a partly logged day offers to move it to the next day.
      <em>✉ Create email checks</em>, under the calendar, adds one “Email check” to-do for the week — 1.5 hours on
      each ticked weekday, 7.5 hours for all five — so a day's card moves to another day like any to-do. Days added
      later join the week's email check; separate checks made earlier can be joined into one from the same button;
      and an email check carried forward into a week that has one adds its unspent hours to it. The bar that appears at the bottom
      after a change offers to undo it.
    </dd>

    <dt>Day</dt>
    <dd>
      One day read back like a diary: everything you wrote down on it, from every tab. It shows the diary
      (mood and moments), time logged, the calendar, to-dos (planned that day or ticked off on it) and small
      tasks, meetings, notes in Experiments, Reading, Network, Pathways, Practice and Failures, ideas jotted down,
      the Logbook (actions added or done, comments, time on them), expenses and CV entries. A part with nothing
      in it is left out. Move with ‹ ›, the date, or the ← → keys. Click anything to change it in its own tab,
      where it opens ready to edit (a small task lights up); <em>← Back to Day</em> at the bottom left brings you
      back to the same day.
    </dd>

    <dt>Undo</dt>
    <dd>
      <em>↶ Undo</em> at the top right, or Ctrl+Z, takes back your latest change in any tab — an edit, an addition
      or a deletion (a deleted item comes back with its links, notes and everything else deleted along with it).
      Press it again to go further back, through the changes of this session; hover over it to see what it will
      undo. Changes made within a second of each other count as one. The Outlook sync is not something it undoes.
    </dd>

    <dt>Reminders</dt>
    <dd>
      A few words and a date: on their own, or attached to something in the app. <em>Reminders</em>, at the top of
      Week above the Outlook line, lists every open one by date, whichever week is on screen: overdue (in red), today,
      the next 7 days, later. Type in its first line, pick a date (and how it repeats, if it does) and press Enter to
      add one on its own. The ⏰ beside a small task, a to-do, a note or topic in Experiments, a project or milestone in
      Planning, a Pathways item (in its panel, or the List), a meeting, each of a meeting's agenda items and actions
      (yours and others', and in the open actions above them), a person in Network or a reading (open it)
      sets one on that item where you are, its words taken from the item; it then shows the next date (red once it is
      due), and clicking it shows the item's reminders to tick done or change. In the list, ↗ opens the item it is on
      (a small task or to-do on the day it is on now), with a button there back to Week. ✓ ticks one done: one that
      repeats moves on to its next date, counted from its first (a monthly one on the 15th, put off to the 18th and
      done then, comes back on the next 15th). ⏱ puts one off; ✎ changes it (its words, a longer note, the date, how
      it repeats and until when — every N days, weeks, months or years, or every year by the lunar date) or deletes
      it. <em>Show done</em> lists the finished ones, to bring one back. The number due shows on the Week tab, in
      every tab. They show only while the app is open: nothing is emailed or sent to your phone. Yours alone. Needs
      <code>0089_reminder.sql</code> (and, for agenda items and actions, <code>0090_reminder_meeting_lines.sql</code>;
      reword one and its ⏰ starts afresh, though its reminders stay in the list).
    </dd>

    <dt>Outlook</dt>
    <dd>
      Connect your published Outlook calendar (Week › Connect Outlook calendar). It syncs when you open Week, if
      the last sync is a few hours old, and with Sync now — for this week, or further ahead if you choose
      so in the Outlook settings. New events
      wait under <em>From Outlook — to review</em>, dashed on the calendar and not counted as planned: give each a
      category (and project), adjust its times or hours, then <em>Keep</em> it, or mark it <em>Irrelevant</em> —
      this one, or every repeat — and it never comes back. <em>Tentative</em> keeps it on the calendar, dotted and not
      counted as planned, until you confirm it from its card's menu; events Outlook shows as tentative (or not yet
      accepted) arrive tagged so, and the mark follows when you accept or decline there. Any meeting can be marked
      tentative from its menu. Put hours in an event's <em>h</em> box and <em>Keep</em> becomes <em>Keep as to-do</em>:
      it is kept as a to-do instead of a meeting — for what you note in Outlook as something to do — on its day,
      those hours as its estimate, no clock time, ticked off when done (all-day events come in as to-dos already); a meeting already kept can be turned into one in its editor (<em>Duty / to-do</em>). Events moved in Outlook move here too unless already
      logged; events removed or cancelled there disappear if unreviewed. A kept one (not yet logged) gets a
      <span style="color: var(--danger)">red rim</span> on the calendar: from its card's menu,
      <em>Remove it</em>, <em>Keep, struck through</em>, or <em>Keep as planned</em> (if you are still
      going); if it comes back in Outlook, the rim goes. Ignored events can be
      brought back in the Outlook settings. The calendar link stays in your database.
    </dd>

    <dt>Planning</dt>
    <dd>
      Projects under each project-based category, with dates, planned hours and milestones, against the hours
      logged. Drag a project's ⠿ handle (or press ↑ ↓ on it) to put the projects in a category in your own order (until you do, ★ first, then by end date; a new one goes on top; needs <code>0074_project_order.sql</code>; project menus in other tabs list them in this order too), and a milestone's to put a project's milestones in order. Above them, how much of the planning
      horizon is still free per area. Below, the weekly targets and settings. A Planning project can stand for a shared project (<em>Shared project</em> in its details; marked ⇄),
      so its milestones are kept in one list, in step both ways: the shared project's public milestones come in
      (⇄), and the Planning project's own go over as private ones (🔒, only you see them there) — those it had when
      linked, and any you add after, here or there. Editing one here edits it there (a public one, for everyone on
      the project); its planned hours are your hours on it there (seen by nobody else); ticking it done ticks it
      there too. A private one deleted in either place is deleted in both; a public one is deleted on the shared
      project. A milestone comes after milestones of its own kind only. They work like any milestone: in the plan,
      in <em>+ From milestones</em> in Week, and for logging time; logged time stays when one is deleted.
    </dd>

    <dt>Pathways</dt>
    <dd>
      Four views: <em>Ambitions</em>, <em>Map</em>, <em>List</em> and <em>Outputs</em>. The <em>Map</em> shows where your work is heading: rows for Awards, Publications &amp; code/database, Teaching, Outreach and Grant
      Writing, time running
      from now to a horizon you choose (3–20 years). Add projects (linked to a Planning project — + From Planning brings several at once, each into its
      area's lane with its dates — or potential, dashed, with person-months and cost),
      people (with their strengths and share of time), grants and awards. Drag an item to move
      it in time or across lanes, drag its right edge to stretch it, drag its ○ onto another item to link them (an
      arrow from one to the other), and click it to edit. (There are no goals on Pathways: your ambitions are its big aims.) A new project (or grant) can also be created in Planning from here: choose “+ Create it in Planning too” and a category. Linking an item to a Planning project takes its name and dates, and can show its milestones (◆ at their due dates, read from Planning). An item linked to a Planning project shows that project's name and dates, and
      moving it on the map moves the project too.
      <em>Ambitions</em> (the first view): your few big ones, as columns, and every activity once, as a row under its
      type of work (Publications, Grant Writing, Awards, Teaching, then Outreach when there is any).
      Your ambitions are the subtopics of one theme in Experiments (“Innovation ambitions” to begin with: its title is
      yours to change as the theme moves on, and it cannot be deleted). Add one with <em>+ Ambition</em>; click its
      name to open it at the side: rename it, mark it ☾ dormant when it rests for now or ⊘ outdated when it is done or let go (either way it shows, greyed, under
      <em>All</em>), and read, add (Enter) and drag ⠿ to reorder its notes — the same notes as in Experiments (<em>Experiments ›</em>),
      the first one that holds shown under its name. Drag its ⠿ (or press ← → on it) to put them in your order —
      each keeps its colour. Click a cell to tick
      an activity for an ambition, or untick it: an activity can serve several. A hollow square means it serves that
      ambition only through its links (an arrow towards the ambition, or to something that serves it); click it to
      tick it. Each type's heading counts what serves each ambition, so a <strong>0</strong> is a gap: its
      <strong>+</strong> adds something there — new, from Planning (a project, or find one by name for its milestones),
      or an activity on Pathways already, ticked for it. <em>Active</em> hides what is done, retired or declined
      (<em>All</em> shows it, greyed); <em>Period</em> keeps what overlaps this year, the next 12 months, or months you
      choose (one without dates always shows, as “no dates”); the counts follow both, and both are remembered on this
      computer. Clicking an activity's name opens it at the side, where <em>Serves the ambitions</em> ticks them too.
      Needs <code>0080_pw_node_ambition.sql</code> (each item's one ambition so far becomes its first tick), then
      <code>0081_ambitions_in_experiments.sql</code>, which copies the ambitions you had as goals into Experiments —
      their descriptions, Thoughts and earlier wordings as notes — and turns arrows straight to one into ticks. On the map
      the ambitions are not drawn: a card's small squares, top right, show the ambitions it serves (hollow: through
      its links); click an ambition's name above the map to bring it forward and fade the rest (click again for all),
      and a project put on the map meanwhile serves it.
      Clicking an item opens it at the side, the map still in sight (<em>Logbook ›</em> at its top, for one with a
      project, shows that project's actions in the Logbook), with up to three tabs: <em>On the map</em> (the
      item itself), <em>In Planning</em> for one linked to a Planning project (the project's details and its milestones,
      as in Planning — saving there updates the map) and <em>Experiments</em>: the topics and subtopics from Experiments
      on it. Link one already there with <em>+ Existing…</em> (find it by its title or notes), or start one with
      <em>+ New</em> (a subtopic under a topic, or a topic of its own); open one to read its notes, add one (Enter) or drag ⠿ to reorder them,
      <em>Experiments ›</em> to change it there, ✕ to unlink it (it stays in Experiments). A topic can be on several
      items. A card counts its experiments. Needs <code>0076_pw_experiments.sql</code>. Above the map, <em>Not on the
      map yet</em> holds your live Planning projects not on it: drag one into a lane, or focus it and press Enter for its area's lane. Type in its box to find a project by name: it shows
      with its open milestones, each of which can go on the map on its own (◆, named and dated by the milestone —
      moving it moves the milestone in Planning; needs <code>0077_pw_milestone.sql</code>). <em>+ From Planning</em> finds
      them the same way. <em>Delete project</em>, in a project's item's editor, deletes the project from
      Pathways and Planning both (as deleting it in Planning takes it off the map); <em>Take off the map</em>, in a
      milestone's, takes off just the item: the milestone stays in Planning.
      Mark a project <em>hands-on</em> (✋, in its editor or on its row in the List) when your own research time
      goes into it substantially; it stands out on the map, bolder and shaded.
      Dates on Pathways are months: an item runs from the start of its first month to the end of its last
      (a linked Planning project keeps its exact days, but shows months here too).
      An item can list its <em>contributors</em> from your group (in its editor), to record who is involved;
      members do not see Pathways.
      An <em>award</em> (in the Awards row) goes through the same stages as a grant.
      The <em>Grant Writing</em> row holds grant applications: writing period up to the deadline, stage
      (drafting, submitted, awarded, declined) and, if you like, the amount sought. Link a grant to whatever it
      would fund, in any lane; that item reads “funding pending” until the grant is awarded, then “funded”. Projects under Proposals in Planning arrive here as grants.
      <em>List</em> (the third view) shows every item by lane, with quick entry at the top — kind, title, lane and
      optional dates, Enter to add and straight on to the next — and each item's links, which you can add
      or remove right there. <em>Outputs</em> (the fourth view) is the group's map of what it has developed, in three bands —
      inference algorithms; data, models &amp; simulators; others — with time running left to right by when each
      was developed. Each output has its contributors, the publications it belongs to (picked from Publications
      &amp; code/database), and a link to where its data or code lives. Drag an output's ○ onto another to connect
      them; pick a contributor to bring their outputs forward. An output can be changed by whoever added it, its
      contributors, and you.
      “Copy catalogue” gives the cards as YAML, ready to seed a shared repository.
    </dd>

    <dt>Members</dt>
    <dd>
      Your group's members (students, collaborators) sign in to this same app and see only tabs of their own:
      <em>Logbook</em>, <em>Projects</em> and <em>Reading</em> (their own reading list, private to them — you cannot see it
      either). Nothing else here — your planning, time, targets, Pathways — is
      visible to them. To add a member: invite them in Supabase (<em>Authentication › Users › Invite user</em>; they
      get an email to choose a password), then <em>+ Add a member</em> here: pick them from your Planning projects
      under Research › Supervision (their name then follows Planning) or, for anyone else, type a name.
      You come first in the list, with the projects you are on. Everyone can minimise a project with its ▾ — remembered
      for them from one log-on to the next, on any computer, and the same in Projects and the Logbook. <em>Show</em>, in
      both tabs, lists the current projects, the done ones, all, or just one; in the Logbook each project lists its
      milestones, with <em>+ action</em> under each. Everyone on a project can mark it <em>Done</em>, which moves it to the done list (<em>Reopen</em> brings
      it back), and delete it. A member's delete puts it in the <em>Bin</em> at the top of this tab: it goes for
      everyone on it, with its milestones and actions, but nothing is lost until you choose — <em>Restore</em> brings
      it all back, <em>Delete for good</em> removes it, private milestones included.
      Members log their time in the Logbook, where each project lists its milestones, each with the hours they expect to
      give it (their own figure, set in Projects), and each milestone its actions. On an action on a shared project they
      can project hours, breaking the milestone down, and log the hours they spend (a date with start and end times, or
      just hours). Those hours are theirs alone. A member's <em>Time</em> tab here shows only the share of each week's
      logged time that went to each project, for the period you choose (a week, four weeks, three months, all, or your own dates), overall and week by week, with time on a private milestone counted in its project. Their hours, the
      times they worked and what they projected cannot be read, by you or by other members.
      The <em>Logbook</em> is built on actions: each project's actions, milestone by milestone, each with its own dated
      thread of comments and links. Tick off what is done, add what comes up under a milestone, drag the ⠿ handle to
      put them in order, click an action to rename it, and use <em>comment / link</em> to add to its thread. Your
      Logbook covers the shared projects you are on and your Planning projects; a member's covers their shared projects.
      The same open actions show in Week's log window once a project is chosen: tick them off, add new ones, or click
      one's text to reword it (Enter saves, Escape leaves it as it was); Enter in a comment adds the comment.
      A logged entry's window has <em>To Logbook ›</em>, to its project's actions there.
      On a public milestone of a shared project, everyone on the project sees every action and its thread, and can
      comment on any of them, but ticks off, renames, reorders and deletes only the actions they logged themselves.
      Actions on a private milestone, or on no milestone, stay their author's (and, for a member's, yours). Under
      each member are their projects (several each). Everyone on a project is a collaborator: you or any member can start
      a project (whoever starts it is on it), and any collaborator can add others from the group; only you take people
      off a project or delete it. You and they set a
      project's milestones the way you set yours in Planning — start and due dates, what each comes after (dates it
      does not set itself are implied, in italics), a hard deadline and notes — and both of you tick them off, and
      put them in order by dragging the ⠿ handle. Each
      person sets <em>Your hours</em> on a milestone: the hours they plan to put in, seen by nobody else. Anyone
      on a project chooses, when making a milestone, whether everyone on the project sees it or only they do (🔒). A
      private milestone is hidden from everyone else, you included when a member makes it, and so are the actions,
      comments and logbook entries on it. The choice stays once made, and a milestone comes after milestones of its
      own kind only: public after public, private after your own private ones. A public milestone can name a
      <em>Lead</em> — anyone on the project, a member or you — shown on its line and in the Logbook; it is a label
      only, and everyone on the project still edits the milestone. Then
      come their Logbook, where you read their threads and reply. A comment can be taken back on the day it
      was written; after that it stays. You can edit your own comments at any time with ✎; an edited comment keeps
      its date and is marked <em>(edited)</em>. Actions are not to-dos and never appear on Week's lists, but the same actions
      appear when you log a block in Week, to tick, add, comment on and reorder there; time is logged there, never per
      action. <em>Actions done</em> keeps the history of every action ticked off, by month, with its thread.
      <em>Export logbook</em> saves it as a Markdown file, to keep on OneDrive or take along when they leave; entries
      written before the Logbook moved to actions stay readable under <em>Earlier entries</em>.
      <em>Take out of the group</em> ends their access but keeps their logbook. <em>See what they see</em> shows their
      tabs exactly as they see them, read-only, until you go back to your view. On the Pathways map, a project can
      stand for a member's project, and then shows how many comments its actions had this week.
    </dd>

    <dt>Time</dt>
    <dd>
      Where the time went over a period: hours against target per area, and a breakdown you can click into — all
      work › area › category › project › milestone. Under Writing hours, Input: of the hours you marked 📥 Input or 📤 Output
      on the entry (click the chosen one again to leave it unset), the share that was input, against your target (70% unless you change it under Planning › Edit
      targets and settings) —
      a bar below Writing's, and beside each week's writing bar a second bar for that week's share.
    </dd>

    <dt>Reading</dt>
    <dd>
      Journal articles, books, chapters and reports you read: details (a DOI fills them in from Crossref), status —
      reading, to read, finished, abandoned — with start and finish dates, an optional project, dated notes and quotes (with a
      page if you like: a quote is the words as written, with your note on it attached), a citation and BibTeX to copy, a category of your own to classify it (type a new one or pick one
      you have used, then filter by it), and a link to it on OneDrive or a web page. Nothing is uploaded here: copies
      stored in the past still open, and each can be removed. <em>Quotes</em> lists every quote
      from every reading, newest first, to search and copy — each as “…” (Author, year, p. 12) with its note under it;
      click where one is from to open that reading.
    </dd>

    <dt>CV</dt>
    <dd>
      Achievement records by CV section, with a tailored form for supervision, and a LaTeX export
      (<code>jobshort</code>/<code>joblong</code>) for your CV source.
    </dd>

    <dt>Experiments</dt>
    <dd>
      <em>Life is experiments</em>: Tips, Failures, Practice and Diary in one tab, laid out like the Logbook. Umbrella
      topics, each with subtopics, and notes under either. Every note carries one or more tags — Tip, Hypothesis,
      Practice, Self, Innovation, Modelling, Teaching (<code>0079_exp_teaching.sql</code>) — and the buttons at the top show just one tag; the search box finds words in notes and topic names.
      One topic is the theme of your ambitions (<code>0081_ambitions_in_experiments.sql</code>), marked <em>Ambitions on
      Pathways ›</em>: its subtopics are your ambitions, the columns of Pathways' Ambitions view. It is always there
      and cannot be deleted; rename it as the theme moves on.
      A topic or subtopic can carry tags too (click its title to set them, or set them when you add it): they count for everything
      under it, so showing a tag shows that topic whole, with its subtopics and notes. A new subtopic starts with its
      topic's tags; one with none of its own shows its topic's, lighter. A new note starts with its
      subtopic's tags (or, with none there, its topic's); change them before you save it if they do not fit.
      <em>By date</em> lists every note newest first, a month at a time, each with its topic; <em>Topics</em> goes back.
      Drag ⠿ (or focus it and press ↑ ↓) to order topics, subtopics and notes, also with a tag or search picked: what is hidden keeps its place. Mark a note, topic or subtopic
      outdated with the ⊘ at the far right of its row, which shows when the pointer is over it (on a phone, open it and
      use <em>⊘ Outdated</em> in its form): it stays where it is, in grey, with ⊘ in red; click ⊘ again to make it current.
      A note, topic or subtopic has a level in between too: <em>☾ dormant</em>, for one resting for now that may come back. Its ☾ sits just
      before the ⊘ (on a phone, pick <em>Active</em>, <em>☾ Dormant</em> or <em>⊘ Outdated</em> in its form); it stays in place, a little
      quieter, and each topic counts its dormant notes beside its outdated ones. Click ☾ again to make it active. A dormant
      ambition shows on Pathways only under <em>All</em>, as an outdated one does. <em>☾ Fold dormant</em>, beside
      <em>⊘ Fold outdated</em>, folds dormant notes away the same way, behind a <em>▸ N dormant</em> line. <em>⊘ Fold outdated</em>, at the right of the bar, folds
      outdated notes away behind one <em>▸ N outdated</em> line in each topic (and month, by date), which opens them in
      place; it stays so until you click it again. Click a note's text to change its text and
      tags, move it to another topic, or delete it; click a topic's or subtopic's title to rename it, change its tags, or
      delete it.
      Topics and subtopics start folded each time you come to the tab, so the list stays short (with a tag picked too; a search opens what matches, and you can fold that as well); click the ▸ beside a title to open or fold it, and the title itself to edit
      its name and tags. When Experiments was set up, what you had in the four
      old tabs was copied in as notes (mood, ratings and formulations written out as text); the originals are kept, and
      reachable from the links at the foot of the tab and from hypotheses on Planning and Members. Private to you.
    </dd>

    <dt>Tips</dt>
    <dd>
      Checklists you keep by topic — submitting a paper, examining a thesis, setting up a lab computer — each with
      a category of your own and notes. Tick items as you go through them, and <em>Untick all</em> to use the list
      again; drag ⠿ to reorder, or paste a list to add every line at once. Search as you type, like
      <em>Everything</em>: every word must appear somewhere in the topic (title, category, item or note), in any order;
      <code>"exact phrase"</code>, <code>a|b</code> for either, <code>!word</code> to leave out. ↑ ↓ move through the
      results, Enter opens one (or creates it, if nothing matches), and <kbd>/</kbd> or <kbd>Ctrl</kbd>+<kbd>K</kbd>
      goes back to the search box. Private to you.
    </dd>

    <dt>Failures</dt>
    <dd>
      Hypotheses under general themes of yours: each with its test, the lessons from failure, the date it was created
      and a deadline. Tick a hypothesis complete when it is done (the date is kept; untick to reopen); one past its
      deadline and not ticked is marked ⚠ overdue. Each takes two lines — the tick, the hypothesis, its dates and
      Edit; then its project and milestone, and the way there — so many fit in view; click a hypothesis to read its
      test and lessons and its <em>observations and calibrations</em>: dated notes, newest first, added as the work
      goes on (Enter adds one; click one to reword, redate or delete it). <em>Ongoing</em>, <em>Overdue</em> or
      <em>All</em> chooses which to list, and <em>From</em>/<em>To</em> keeps those under way in those dates
      (created by the end, and not completed before the start); your choice is remembered in this browser.
      A hypothesis can be on a project or one of
      its milestones, from Planning or a shared project; where a Planning project stands for a shared one, it shows
      in both. They appear in an opened project in Planning and on projects in Members, and on a milestone when you
      click it. <em>Open in Failures ›</em> and <em>+ Hypothesis ›</em> there bring you to this tab;
      <em>Open in Planning ›</em> and <em>Open in Members ›</em> here take you to the project, and each way leaves a
      ← Back button. A theme can be deleted once it is empty. Private to you: members don't see them, on shared
      projects or anywhere else.
    </dd>

    <dt>Budget</dt>
    <dd>
      Your grant and project budgets, each with its total, dates and (if you like) its Planning project. A budget has
      <em>lines</em> — what the money is for, with a plan and an account code — and <em>expenses</em>: a date, a line,
      what for, a detail and the amount. What is used and what remains are added up from the expenses, for each line
      and for the whole; a line over its plan is marked ⚠, and the total shows how much is not yet in any line. Click a
      line to see only its expenses (and to add one to it). <em>Import .xlsx…</em> reads a sheet laid out as yours: a
      header row with <em>Plan</em> and <em>Used</em>, the lines below it down to <em>Sum</em> (the total), and further
      down a table with <em>Amount</em> and <em>Date</em>, whose <em>Category</em> names the line. A “Used” written as
      a sum of numbers (=425+450…) comes in as one expense a number. Private to you.
    </dd>

    <dt>Network</dt>
    <dd>
      The people you know: names (and another name, or what they go by), title, institution, country, e-mail, what
      they work on, notes, and tags of your own (Industry, Academia…; a person can have several). Each time you met is
      a dated note under them, newest first; the list sorts by name or by when you last met, filters by tag, and
      search looks through everything, notes included. <em>Opportunities</em> lists schemes and calls by deadline (⚠
      once passed, “soon” within 30 days; tick them done). <em>Organisations</em> lists the bodies you deal with and
      the people whose institution names them. <em>Import .xlsx…</em> reads a workbook laid out as yours: each sheet of
      people becomes a tag, someone on two sheets becomes one person with both, and the Interactions cells are split
      into dated notes; importing again adds only what is new. Private to you.
    </dd>

    <dt>Meetings</dt>
    <dd>
      Your meeting logs, one <em>series</em> for each (a person, a group, or general meetings), linked to a Planning
      project if you like. A meeting can be planned ahead with its <em>Agenda</em> — one item a line, ticked off on the
      day — and then kept with its <em>Discussion</em>, <em>My actions</em>, <em>Others' actions</em> and <em>Observations</em> (your own comments on how it went). Write a
      line for each point: in the discussion each line is a bullet (“  - ” nests one); in the agenda and both lists of
      actions each line is a tick box, ticked on the meeting itself. What you write is <em>saved as you type</em> (a moment
      after you stop, and at once if you switch tab or window), and kept on this device meanwhile, so a reload, an undo or
      a lost connection in a long meeting loses nothing: come back to Meetings and the form is open as you left it.
      <em>Save and close</em> (or <em>Add meeting</em>) closes it, adding a new calendar entry if you asked for one;
      <em>Cancel</em> puts the meeting back as it was when you opened it (a new one is deleted), and one Undo does the same
      afterwards. Ticking one of <em>My actions</em> opens a box for a
      comment on how it went (Enter adds it, <em>Skip</em> or Esc leaves it), and <em>comment</em> beside any of them adds
      one later: each shows under its action, dated, newest first (✕ deletes it), as on a Logbook action. A web address shows as a short <em>link</em> (the address on hover), or write [text](https://…) to name it. <em>+ Note</em>, beside
      <em>+ Meeting</em>, keeps a few dated words on the series that are not a meeting — an impression of a student's work
      while you review it, say: it shows 📝 among the series' meetings by its date (Edit, Delete), and the search finds it
      (Ctrl+Enter adds it). Meetings still to come are
      listed first, under <em>Coming up</em>, soonest first. A meeting can be tied to its entry on the Week calendar
      (<em>Link to the calendar…</em> in its form: one of that day's meetings, or <em>+ Add to the calendar</em> with
      its times); its <em>📅 date and time ›</em> then opens that week with the meeting picked out, and
      <em>← Back to the agenda</em> returns. From the calendar, a meeting's menu has <em>📋 + Agenda…</em> (a new
      meeting here for it, with its date and title) or <em>📋 Open agenda ›</em>, and meetings with an agenda show 📋;
      <em>← Back to Week</em> returns. Actions not yet ticked are listed at the top of the series: <em>My open
      actions</em> (<em>→ Week</em> makes one a to-do this week; ✓ asks for a comment, if you like, then <em>✓ Done</em> ticks it) and <em>Waiting on others</em> (✓ when
      it is done). Search finds meetings with
      every word you type, across all series.
      <em>Import .tex…</em> reads your LaTeX logs (<code>\section*{'{'}DD-MM-YY. Title{'}'}</code> and
      <code>\paragraph{'{'}Heading.{'}'}</code>) into a new series or one you have, never adding a meeting twice:
      I will, Actions and Next steps become My actions, They will becomes Others' actions, Impressions and Comments become Observations; every other heading — Purpose,
      Update, Decided, Open… — becomes a labelled line of the discussion, so nothing is lost.
      <em>Export .tex</em> writes a series back as a .tex file with its parts. Private to you: nobody else sees
      them, not on shared projects either.
    </dd>

    <dt>Diary</dt>
    <dd>
      A line a day, and a look back each month. For a day: the <em>happiest moment</em> and why it happened, the
      <em>worst moment</em>, each with a life area if you like (work, family, friends, health, self, other), and your
      <em>mood</em>, 1–10 (click the same number again to clear it); ‹ › or the date go to another day, and
      <em>Save</em> keeps it (saving it blank removes the day). Below, the day's month: the average mood (against last
      month), the highest and lowest days, how many days are written and how many were good (7+) or hard (4 or less);
      the mood day by day (hover for the day, click to open it; the dashed line is the average); the moments, newest
      first, with ☆ to star the ones that stand out (and <em>Starred only</em>); where the moments come from, by life
      area, with the average mood on days whose happiest moment was there; where the time went, from what you logged
      in Week and Time; and your reflection on the month. Private to you: nobody else can read it.
    </dd>

    <dt>Practice</dt>
    <dd>
      Reading, writing and speaking, practised day by day. A practice has a goal and can run over several days;
      <em>+ Session</em> adds a day's work on it: the date, the skill, the minutes, what you did, and your own
      evaluation — 1–5 on that skill's criteria (click a number again to clear it), what went well, what to fix and
      your focus for next time. That focus shows on the practice, and at the top of the next session's form. Click a
      session to read its feedback, edit or delete it; <em>Reading</em>, <em>Writing</em> or <em>Speaking</em> at the
      top shows only that skill's sessions. <em>Finish</em> puts a practice under <em>Finished</em> (<em>Reopen</em>
      brings it back). Private to you.
      <br /><em>+ Problem formulation</em> on a practice formalises a debate as a twin of its conflicting views: the
      question; the <em>views</em> side by side, each with its own objectives (and what measures them) and its
      underlying assumptions — an objective can be tagged <em>System</em>, <em>Member</em> or <em>Stakeholder
      group</em>, for whose objective it is (click the tag again to clear it), and the tag shows wherever the
      objective is picked; the <em>conflicts</em> — two objectives that pull against each other, and why; and the
      <em>data for validation</em>, each dataset linked to the objectives and assumptions it would test (O and A
      chips), with those not yet backed by any data listed beneath. Edit freely, then <em>Save</em> (one undo);
      <em>Revert</em> goes back to what was saved. Log the days spent on it as <em>Formulation</em> sessions, rated on
      their own criteria.
    </dd>
  </dl>

  <h2>Categories</h2>
  <p class="muted small">
    Your own notes, kept in your database. Under Planning › Categories you can add, rename, change the kind of, and
    remove categories: one nothing uses is deleted; one with history is retired — gone from every list, but past
    hours keep its name, and it can be restored. A category with live projects must be emptied first.
  </p>
  {#if tax}
    {#each tax.areas as a (a.id)}
      <h3>{a.label}</h3>
      <dl class="cats">
        {#each tax.categories.filter((c) => c.area_id === a.id) as c (c.id)}
          <dt>{c.label} <span class="muted kind">{c.kind}</span></dt>
          <dd>{#if c.description}{c.description}{:else}<span class="muted">No note yet.</span>{/if}</dd>
        {/each}
      </dl>
    {/each}
  {/if}

  <h2>How the numbers are worked out</h2>
  <dl>
    <dt>Targets</dt>
    <dd>
      Each area has weekly hours for its own work and for email. Both Planning and the Time tab count
      {#if tax}{tax.weeksPerYear}{:else}your{/if} working weeks a year. In the Time tab a period's target is those
      planned hours (email included) shared over every day, with the weeks off spread evenly across the year, so a
      year's target matches Planning's and a single week's comes a little under its planned hours. Weekly averages
      are per working week, to compare straight with the targets. A period still under way is judged only on the
      days so far. Changing a target applies from a chosen date, so earlier periods keep the target they had.
    </dd>

    <dt>Email</dt>
    <dd>
      Email is one shared pot: time logged under any Email category counts in equal shares to every area that has
      an Email category (Teaching, Admin and Outreach), in Time and in Planning alike. Log it under whichever Email
      category you like.
    </dd>

    <dt>Remaining time (Planning)</dt>
    <dd>
      Capacity over the period chosen with the buttons in Planning (2 weeks to 24 months), minus
      <em>routine</em> time — non-project categories, projected at your pace over the last {PACE_DAYS / 7} weeks —
      minus hours <em>committed</em> to live projects: each project's planned hours less what is already logged,
      spread evenly to its end date, counting only the part inside the horizon. What is left is free.
      Projects in routine categories (such as one per supervised student) count through routine time, not twice.
      Hover over an area's row (or tab to it) to see these hours by project and by routine category.
      A project's planned hours are the sum of its milestones' hours — marked Σ — when every milestone (other than
      dropped ones) has hours, or when the project has no figure of its own; otherwise its own figure. With no end date, a project ends with its latest
      milestone. When the plan comes from milestones, each milestone's remaining hours are spread over
      its own dates, so work due soon weighs on the near term. A milestone can <em>come after</em> others in its
      project (choose them when editing it): with no start date of its own, it starts when the last of those is due,
      and one with no due date is due when the first milestone after it starts. Dates still missing are the
      project's start and end. Dates a milestone does not set itself are shown in italics; hover for where they come
      from. A milestone ticked done that took longer than planned does not make the project “over plan”.
    </dd>

    <dt>Weeks</dt>
    <dd>Weeks start on {tax ? DAYS[tax.weekStartsOn] : "the day set in Planning"} (change it under Planning › Allocation).</dd>

    <dt>Clock times</dt>
    <dd>
      Times are stored as diary times — 09:00 is 09:00 whatever the season — so days split at midnight and
      there are no 23- or 25-hour days when the clocks change. Imported invites are converted to your own time.
    </dd>
  </dl>

  <h2>Privacy</h2>
  <p>
    Everything is yours alone. The database only returns rows you own, and that rule lives in the database
    itself, not just in this app.
  </p>
</section>

<style>
  .help { max-width: 46rem; }
  .lede { font-size: 1.02rem; }
  .help h2 { margin-top: 2rem; }
  dl { margin: 0; }
  dt { font-weight: 600; margin-top: 1rem; }
  dd { margin: 0.2rem 0 0; color: var(--ink); white-space: pre-line; }
  .help h3 { margin-top: 1.2rem; font-size: 1rem; }
  .cats dt { margin-top: 0.6rem; }
  .kind { font-weight: 400; font-size: 0.8rem; font-family: var(--font-ui); }
  .small { font-size: 0.85rem; font-family: var(--font-ui); }
</style>
