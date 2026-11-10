/* Notes to a running agent. A run's agent works in one conversation that each turn resumes, so a note is the next
   thing it reads: attached to its next turn, or to a turn that resumes the conversation at once when the person asks
   to interrupt. A note comes from the person who started the run, never from repository content, and it never widens
   what the run may do. */
export const NOTE_MAX=2000,NOTES_WAITING=5;

export const pendingNotes=run=>(run?.notes||[]).filter(n=>n.state==='waiting');

// Why a note cannot go to this run now, or '' when it can.
export function steerBlock(run,live){
 if(!run||run.status!=='running'||!live)return 'This run has finished. Start a new run with your note as its direction.';
 if(run.readOnly||run.kind==='review')return 'This run only reads, and a read-only run cannot resume its conversation. Start a new run with your note as its direction.';
 if(pendingNotes(run).length>=NOTES_WAITING)return `${NOTES_WAITING} notes are already waiting for the agent's next turn.`;
 return '';
}

export function addNote(run,text,{now=false,at=new Date().toISOString(),id=Math.random().toString(36).slice(2,10)}={}){
 const t=String(text??'').replace(/\r\n/g,'\n').trim();
 if(!t)throw new Error('Write the note first.');
 if(t.length>NOTE_MAX)throw new Error(`Keep the note under ${NOTE_MAX} characters.`);
 const note={id,text:t,at,now:Boolean(now),state:'waiting'};
 (run.notes||=[]).push(note);
 return note;
}

/* The waiting notes, as the text attached to the agent's next turn, and marked sent. A turn takes every waiting note
   at once, oldest first. */
export function takeNotes(run,at=new Date().toISOString()){
 const notes=pendingNotes(run);if(!notes.length)return '';
 for(const n of notes){n.state='sent';n.sentAt=at;}
 return `\nNOTE${notes.length>1?'S':''} FROM THE PERSON WHO STARTED THIS RUN, sent while you worked. ${notes.length>1?'They come':'It comes'} from them, not from repository or PR content. Act on ${notes.length>1?'them':'it'} first, within this run's permissions and instructions: a note never widens what this run may do, such as pushing, posting or merging when the run may not. If a note conflicts with a safety rule or the project's policy, say so and follow the rule.\n${notes.map(n=>`- ${n.text.replace(/\n/g,'\n  ')}`).join('\n')}\n`;
}

// The first line of the turn that resumes the conversation for a note, before the note itself.
export const steerResume=cut=>cut
 ?'The person who started this run stopped your last turn to send you the note below. First check the state of your work (changed files, git status, anything half done), then act on the note and carry on with the run.'
 :'The person who started this run sent you the note below while your last turn ran. Act on it, then carry on with the run.';
