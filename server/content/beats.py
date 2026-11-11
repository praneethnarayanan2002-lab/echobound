"""The beats around each choice: arriving, a conversation, and a memory.

A place is more than a paragraph and two buttons. The player arrives and looks, someone
speaks to them, something of the traveler's forgotten childhood comes back, and only then
do they choose. None of this changes state: replies color a conversation and nothing else.

The thread these beats carry, set up by the intro film: Lumen is the traveler's forgotten
home. The bell's last note was never in the bronze. The bell-keeper sang it every dusk, she
taught it to her child, and the town went silent when they were gone. Why the child left,
and where she is now, are left unsaid on purpose.
"""
from __future__ import annotations

from ..story.models import Memory, SceneBeats, Stair, StoryState, Talk, TalkLine, TalkReply


def _say(speaker: str, name: str, mood: str, text: str) -> TalkLine:
    return TalkLine(speaker=speaker, name=name, mood=mood, text=text)


def _conductor(mood: str, text: str) -> TalkLine:
    return _say("conductor", "The Conductor", mood, text)


def _wick(mood: str, text: str) -> TalkLine:
    return _say("wick", "Wick, the lamplighter", mood, text)


def _maren(mood: str, text: str) -> TalkLine:
    return _say("maren", "Maren, the bridgewright", mood, text)


def _keeper(mood: str, text: str) -> TalkLine:
    return _say("keeper", "The Tower Keeper", mood, text)


def _echo(text: str) -> TalkLine:
    return _say("echo", "The Echo", "light", text)


def _tell(text: str) -> TalkLine:
    """A line of narration inside a conversation."""
    return _say("narrator", "", "neutral", text)


def _station(_: StoryState) -> SceneBeats:
    return SceneBeats(
        arrive="The last train leaves without a whistle. On the empty platform, one lantern is still lit.",
        talk=Talk(
            lines=[
                _conductor("kind", "You are the first to step off that train in more years than I have counted. I kept a lamp lit anyway."),
                _conductor("neutral", "Lumen is quiet now. The storm takes every sound we make and gives none of it back."),
                _conductor("grave", "That lantern you carry. Where did you come by it?"),
            ],
            replies=[
                TalkReply(label="I have always had it.", response=_conductor("kind", "Always is a long time for brass to stay that bright. Somebody loved that lantern.")),
                TalkReply(label="I don't remember.", response=_conductor("grave", "No. I don't suppose you would. Forgive an old man for asking.")),
                TalkReply(label="Why do you ask?", response=_conductor("kind", "Because lanterns like that were only ever made here. Never mind. It is late, and you are wet.")),
            ],
            closing=[_conductor("grave", "The bell lost its last note. I have four notes left that still answer. I think they have been waiting for a hand that fits them.")],
        ),
        memory=Memory(place="station", lines=[
            "A platform in daylight. Petals on the stones. A small hand inside a larger one.",
            "\"Hold it steady,\" someone says. \"There. Now it's yours.\"",
        ]),
    )


def _grove(_: StoryState) -> SceneBeats:
    return SceneBeats(
        arrive="Rain comes through the wisteria one drop at a time. Every lantern in the grove is dark.",
        talk=Talk(
            lines=[
                _wick("startled", "Don't tell the keeper I haven't... oh. You're not him. Sorry. I'm meant to have these lit by dusk."),
                _wick("tired", "The bell used to do it. One note and the whole grove woke up. Now it's me, and a pole that doesn't work."),
                _wick("startled", "Wait. Yours is lit. How is yours lit?"),
            ],
            replies=[
                TalkReply(label="It answers a tune.", response=_wick("neutral", "A tune. Like the old days. Hum it. Please. Just once.")),
                TalkReply(label="Let me help you.", response=_wick("neutral", "Nobody offers. All right. Hum something. See if they remember.")),
                TalkReply(label="I don't know how.", response=_wick("kind", "Then we're the same. Try it anyway. I won't laugh.")),
            ],
            closing=[_wick("startled", "Did you see that? The near ones glowed. They know that tune. How do they know that tune?")],
        ),
        memory=Memory(place="grove", lines=[
            "Small hands, cupped. Something with wings resting inside them, warm as a coal.",
            "\"Gently,\" she says. \"Small things carry the light.\"",
        ]),
    )


def _bridge(_: StoryState) -> SceneBeats:
    return SceneBeats(
        arrive="The storm is waiting at the river. The bridge is made of glass, and it is shaking.",
        talk=Talk(
            lines=[
                _maren("tired", "Stay off the boards. I have been holding them in tune by hand, one at a time, since the bell stopped."),
                _maren("tired", "The bridge only stands while something keeps time for it. I cannot keep time for all of it. Nobody can."),
                _maren("grave", "And there is a thing in the gorge that mocks me. Every knock I make, it knocks back wrong."),
            ],
            replies=[
                TalkReply(label="Maybe it isn't mocking you.", response=_maren("neutral", "Then what is it doing? ...Trying to remember, maybe. Aren't we all.")),
                TalkReply(label="Rest. I'll keep time.", response=_maren("kind", "You? With a lantern? ...All right. I have not sat down in days.")),
                TalkReply(label="What did it sound like, before?", response=_maren("kind", "Like a town breathing in its sleep. You would cross and never notice it was singing under you.")),
            ],
            closing=[
                _echo("...count them... count the lanterns..."),
                _tell("The voice from the gorge is a child's, a half-beat late. You know it the way you know your own hands."),
            ],
        ),
        memory=Memory(place="bridge", lines=[
            "High up, on someone's shoulders. The glass singing under their steps.",
            "Counting lanterns out loud, losing count, starting again. Being told there is no hurry.",
        ]),
    )


def _tower(_: StoryState) -> SceneBeats:
    return SceneBeats(
        arrive="A tower of windows, holding the river in blue glass. Someone has kept one stair swept.",
        talk=Talk(
            lines=[
                _keeper("neutral", "Come in out of it. I heard you crossing. I have not heard anyone cross in a long while."),
                _keeper("startled", "That lantern. Turn it to the light. Let me see the star on its base."),
                _keeper("sorrowful", "Forgive me. For a moment I thought... no. Sit. I owe you the truth about the bell."),
                _keeper("grave", "It is not broken. Its last note was never cast in bronze. Every dusk the bell-keeper sang it, and the bell only answered."),
                _keeper("sorrowful", "She was the last who knew it. She had a child who knew it too. When they were gone, the note went with them."),
            ],
            replies=[
                TalkReply(label="Who was she?", response=_keeper("sorrowful", "The best of us. She could quiet a storm by humming at it. Ask me again at the top of the stair.")),
                TalkReply(label="What happened to the child?", response=_keeper("grave", "Gone, the same night she was. I never learned where. I have wondered every night since.")),
                TalkReply(label="Why are you telling me?", response=_keeper("neutral", "Because that lantern is lit, and no lantern in Lumen has ever lit for a stranger.")),
            ],
            closing=[_keeper("kind", "I am too old to believe in things returning. I would like very much to be wrong.")],
        ),
        memory=Memory(place="tower", lines=[
            "Her face, clear at last. Lamplight on her cheek. She is singing.",
            "You know every note of it. Every note but the last.",
        ]),
    )


def _stair(s: StoryState) -> Stair:
    """The low point, on the climb to the bell. The storm takes the tune; what the traveler
    gave on the way up comes back for them, one note each."""
    helpers: list[TalkLine] = []
    if s.mothRescued:
        helpers.append(_say("moth", "The lantern moth", "light", "Something small lands on your wrist. The moth. It glows once, and the glow is a note."))
    if s.bridgeMethod == "echo":
        helpers.append(_echo("From far below, a child's voice sings one note up the stairwell. It is a half-beat late. It is exactly right."))
    if s.keeperJoined:
        helpers.append(_keeper("kind", "A hand finds your shoulder. The keeper says nothing. He hums one note, badly, and waits."))
    alone = not helpers
    return Stair(
        fall=[
            "Halfway up, the storm finds you.",
            "Thunder reaches into the lantern and takes the first note. Then the second.",
            "The third. The fourth.",
            "The lantern goes dark.",
            "You sit down on the cold stair. You came here for shelter. You are a stranger with a borrowed tune, and now you do not even have that.",
        ],
        helpers=helpers,
        rise=(
            "No one comes. So you breathe in, and find one note still inside you, where the storm could not reach. Then another."
            if alone else
            "The rest you find yourself. They were never the storm's to take."
        ),
        stand="The lantern catches. You stand up.",
    )


def _bell(s: StoryState) -> SceneBeats:
    if s.keeperJoined:
        talk = Talk(
            lines=[
                _keeper("proud", "There she is. I have polished that bell every week for a note that never came."),
                _keeper("grave", "I cannot tell you what to ring. I kept the silence. I have no right to choose the sound."),
                _keeper("kind", "But I knew your mother. Whatever you sing, she would have listened to all of it."),
            ],
            replies=[
                TalkReply(label="I remember her singing.", response=_keeper("proud", "Then you remember more than this whole town. Sing it.")),
                TalkReply(label="What if I get it wrong?", response=_keeper("kind", "It was never about right. She changed the tune every night. It drove the choirmaster mad.")),
                TalkReply(label="Stay with me.", response=_keeper("kind", "I am not going anywhere. I have waited at the bottom of this stair long enough.")),
            ],
            closing=[],
        )
    else:
        talk = Talk(
            lines=[
                _tell("No one climbed with you. The crystal hums in your hands, and the hum has a shape: a voice, very far away, holding one note."),
                _tell("You are alone with a bell the size of a house, and a tune you only half remember."),
            ],
            replies=[
                TalkReply(label="I remember her singing.", response=_tell("The crystal brightens, as if it had been waiting for you to say so.")),
                TalkReply(label="What if I get it wrong?", response=_tell("The bell does not answer. It has waited this long. It can wait for you to be afraid.")),
                TalkReply(label="I'm here.", response=_tell("Your voice goes up into the bronze and comes back warmer than you sent it.")),
            ],
            closing=[],
        )
    return SceneBeats(
        arrive="The stair ends inside the storm's eye. The great bell hangs above you, dark and enormous.",
        talk=talk,
        memory=Memory(place="bell", lines=[
            "A summer dusk. Her hand over yours on the rope. The whole lullaby, line by line, the way she taught it.",
            "And then the place where the last note goes. She always stopped there, and smiled, and waited for you.",
        ]),
        stair=_stair(s),
    )


def _after_restore(s: StoryState) -> SceneBeats:
    keys = (
        "The keeper puts the tower keys in your hand."
        if s.keeperJoined else
        "At the foot of the stair an old man is waiting with a ring of keys."
    )
    return SceneBeats(arrive="", after=f"{keys} \"Welcome home,\" he says.")


def _after_remix(_: StoryState) -> SceneBeats:
    return SceneBeats(arrive="", after="It is not her song. It is yours. Somewhere, you are sure, she is smiling at the cheek of it.")


def _after_quiet(_: StoryState) -> SceneBeats:
    return SceneBeats(arrive="", after="You hum the last note under your breath, once, for her. Then you let Lumen sleep.")


_BEATS = {
    "S0": _station, "S1": _grove, "S2": _bridge, "S3": _tower, "S4": _bell,
    "E_RESTORE": _after_restore, "E_REMIX": _after_remix, "E_QUIET": _after_quiet,
}


def build_beats(state: StoryState) -> SceneBeats:
    return _BEATS[state.currentNode](state)
