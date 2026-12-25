# Phase 8 accessibility and usability acceptance

Use the Phase 7 production commit `083aa6643198a524b797b5021218858e587caffe` as the baseline. Run sessions in a seeded test workspace with fictitious records and role-appropriate accounts. Record the exact build, browser, assistive technology, viewport, theme and role with each result.

## Accessibility acceptance

| Area | Evidence to capture |
| --- | --- |
| Landmarks and keyboard | First Tab reaches the skip link. Enter focuses the main landmark. Tab order follows the workflow. Escape dismisses dialogs and returns focus. Sticky toolbars leave focused items visible. |
| Name, role and errors | Use NVDA with Firefox or Chrome and VoiceOver with Safari. Verify labels, required fields, errors, dialog names, control states, register content and save announcements. |
| Contrast | Check normal text at 4.5:1, large text at 3:1 and applicable controls and indicators at 3:1. Include validation feedback, charts, focus rings and status indicators in light and dark mode. |
| Zoom and reflow | Use 200% browser zoom and check content and controls for loss or clipping. Test reflow separately at 320 CSS pixels. Include short dialogs, longer labels and validation errors. |
| Motion and targets | Check the operating-system reduced-motion setting and the in-app preference. Check target size or spacing against WCAG 2.2 criterion 2.5.8 and verify the app's 44 px primary-control convention. |

Cover the dashboard, incident form and register, search, record detail, CAPA, contractors, induction, reports and administration. Include setup, billing and restricted views. Record each failure with its WCAG criterion, route, reproduction, impact, fix and retest result. Browser automation supplies regression evidence. Complete the assistive-technology and manual zoom passes before public release.

## Phase 7 audit baseline

A Chromium and axe scan of the incident form after an invalid submission covered 320, 768 and 1440 CSS pixels. It measured dark-mode validation text at 3.37:1 on the form card and flagged the notification button's badge text and invalid list children in the expanded desktop navigation. Keyboard testing found that the workspace lacked a skip link and that invalid submissions focused the description ahead of the missing event type. The Library page exposed two main landmarks. These are engineering baselines. Independent usability baselines require participant sessions.

## Independent usability sessions

Recruit 8–12 participants across employee, supervisor, SHE officer, administrator and management roles and a range of computer literacy. Assign only tasks their account can perform. Use fresh equivalent records for repeat sessions. Give each participant the goal and starting page without naming the controls. Start the timer after reading the prompt and stop at the stated result. Mark a task unsuccessful if the participant abandons it, reaches the wrong result, needs assistance or cannot complete it within a consistent predeclared session limit. Log successful tasks above the time target as successful with the time target missed.

| Task prompt | Completion evidence | Proposed target |
| --- | --- | --- |
| Report a pallet that shifted at the loading bay | Confirmation and the matching incident in the test register | < 2 minutes |
| Find the previously reported loading-bay incident | Correct record opened | < 15 seconds |
| Find your overdue barrier inspection | Correct overdue action opened | < 10 seconds |
| Assign the audit finding to the shift lead | Correct person and corrective action confirmed | < 60 seconds |
| Find the named contractor | Correct contractor record opened | < 15 seconds |
| Book a new employee into the next induction | Booking confirmation for the intended session | < 60 seconds |
| Produce the standard report for the supplied period | Correct report preview or export | < 60 seconds |
| Open the specified module from the dashboard | Correct module reached | < 10 seconds |

For each attempt record participant code, role, device, task, time, outcome, assistance, and observations. Report unassisted successes divided by all assigned attempts, with a proposed target of 95% or higher. Report median successful time and number within target for each task. Have participants complete the standard ten-item System Usability Scale immediately after their session. Score odd-numbered answers as response minus one and even-numbered answers as five minus response. Sum those values and multiply by 2.5. Aim for a mean of 85/100 after remediation.

Establish the participant baseline on Phase 7 and repeat on the candidate build. Timed automation, staff walkthroughs and layout checks cannot supply participant completion rates or SUS scores. Keep participant identities and operational data out of GitHub. Publish only anonymized results.

## Release and rollback

The Phase 8 code is a separate pull request. Record exact-commit GitHub and Vercel results on that PR. Public release acceptance remains open until manual accessibility evidence and independent participant results are available and release-blocking findings are retested. Revert the Phase 8 release commit or restore the [Phase 7 Vercel deployment](https://vercel.com/she-i-qpro/studio/68B6ieTi3tDfuGKYzGunhHwvrKfK) if rollback is needed. No database migration is required.
