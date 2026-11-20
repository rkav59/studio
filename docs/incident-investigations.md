# Incident investigations

Open **Risk Management → Incident investigations** to view the register. **Investigate** on an incident opens the creation form with that record selected. Submitting twice for the same incident opens its existing investigation.

An investigation stores the incident type, description, location, time and severity as they were when the case started. The source incident retains its existing ownership and status workflow. An investigation continues to retain that snapshot if the source changes or is deleted.

## Permissions and status

| Role | Access |
| --- | --- |
| Admin or SHE officer | Read all cases in the organisation, create from owned incidents, manage open cases, reassign leads, and close approved cases. A designated reviewer can read and review their case. |
| SHE representative | Create from owned incidents. Edit and submit cases they lead. Read cases they created or where they have an assignment. |
| Authorizer | Read assigned cases, approve or return reviews assigned to them, and complete their assigned actions. |
| Visitor | No investigation access. |

Every assignment requires an active member of the same organisation with an eligible role. Reviewers must differ from the creator and lead. Managers can nominate a reviewer while the case is open. If review gets stuck because a reviewer leaves, a manager or lead can withdraw it and assign a new reviewer. Action owners can record completion on their own assigned actions. Assigned participants can read the case, including witness statements and evidence.

Submission requires findings, a root cause entry and an active reviewer. A review decision requires notes. Approval locks the findings and lets assigned action owners or managers record remaining completions. Closing requires every corrective and preventive action to be complete. The database records each successful change or transition with its actor and time.

## Evidence and release

The private `investigation-evidence` bucket accepts PDF, JPEG, PNG, WebP, text and MP4 files up to 10 MB each. Registered evidence is retained. Downloads use short-lived signed links. An interrupted upload can leave an unregistered object, which is visible only to its uploader while they have case access. Storage administrators can reconcile those objects against `investigation_entries.object_path` using the Storage API. The printable HTML report includes recorded filenames and details.

Apply the investigation migration through the repository's normal Supabase release process before exposing the new routes in a deployed build. Validate sign-in, evidence upload and download, and review by a second user in the target environment. The feature uses the existing Supabase database and Storage service.
