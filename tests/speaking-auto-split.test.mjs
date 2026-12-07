import assert from 'node:assert/strict';
import {
  mapParsedGroupsToExistingFolders,
  mergeAutoSplitIntoPartGroups,
  parseSpeakingAutoSplit,
  parseSpeakingAutoSplitMultiPart,
  splitSpeakingTextIntoChunks,
  splitSpeakingWithAi
} from '../src/utils/speakingAutoSplit.js';

// 1. Test Part 3 multi-group PDF structure (modeled directly on the 48-page Part 3 PDF)
const samplePart3RichLines = [
  { text: 'PART 3', fontSize: 10, isBold: false, page: 1, gapBefore: 999 },
  { text: 'PERSON', fontSize: 22, isBold: false, page: 1, gapBefore: 16 },
  { text: 'A person you only met once recently and want to know', fontSize: 14, isBold: true, page: 1, gapBefore: 24 },
  { text: 'more about', fontSize: 14, isBold: true, page: 1, gapBefore: 16 },
  { text: 'What can we do to leave a good impression on people we meet for the first', fontSize: 11, isBold: false, page: 1, gapBefore: 18 },
  { text: 'time?', fontSize: 11, isBold: false, page: 1, gapBefore: 13 },
  { text: 'What should we not talk about when we meet a person for the first time?', fontSize: 11, isBold: false, page: 1, gapBefore: 13 },
  { text: 'A person you know who really likes taking photos', fontSize: 14, isBold: true, page: 2, gapBefore: 28 },
  { text: '1. Reasons for taking photos', fontSize: 11, isBold: true, page: 2, gapBefore: 16 },
  { text: 'When do people take photos?', fontSize: 11, isBold: false, page: 2, gapBefore: 13 },
  { text: 'Why do people take photos in their daily lives?', fontSize: 11, isBold: false, page: 2, gapBefore: 13 },
  { text: 'Professional photography', fontSize: 11, isBold: true, page: 3, gapBefore: 16 },
  { text: '1. Why do people want a professional to take their photos?', fontSize: 11, isBold: false, page: 3, gapBefore: 13 },
  { text: '2. When do people need a professional to take photos for them?', fontSize: 11, isBold: false, page: 3, gapBefore: 13 },
  { text: 'II. PLACE & EVENT', fontSize: 20, isBold: false, page: 12, gapBefore: 36 },
  { text: 'A noisy place/ A crowded place', fontSize: 14, isBold: true, page: 14, gapBefore: 24 },
  { text: 'Follow-up question: Do you want to come back to this place again', fontSize: 11, isBold: false, page: 14, gapBefore: 16 },
  { text: 'What do you think of the job of a farmer?Is it easy to be a farmer nowadays?', fontSize: 11, isBold: false, page: 14, gapBefore: 13 },
  { text: 'Do you think cities are noisier than the countryside?', fontSize: 11, isBold: false, page: 14, gapBefore: 13 },
  { text: 'Why?', fontSize: 11, isBold: false, page: 14, gapBefore: 13 }
];

const res3 = parseSpeakingAutoSplit({ richLines: samplePart3RichLines, partNumber: 3 });
assert.equal(res3.groups.length, 2, 'Should split into 2 major groups (PERSON & II. PLACE & EVENT)');
assert.equal(res3.groups[0].name, 'PERSON');
assert.equal(res3.groups[0].topics.length, 2, 'Sub-headings inside taking photos should stay merged under parent topic');
assert.equal(res3.groups[0].topics[0].name, 'A person you only met once recently and want to know more about');
assert.equal(
  res3.groups[0].topics[0].questions[0].prompt,
  'What can we do to leave a good impression on people we meet for the first time?'
);
assert.equal(res3.groups[0].topics[1].questions.length, 4, 'Should keep all 4 questions under taking photos');
assert.equal(res3.groups[1].name, 'II. PLACE & EVENT');
assert.equal(res3.groups[1].topics[0].questions.length, 4, 'Should split concatenated farmer?Is it easy... and attach Why?');
assert.equal(res3.groups[1].topics[0].questions[3].prompt, 'Do you think cities are noisier than the countryside? Why?');

// 2. Test Part 2 Cue Cards auto-split
const samplePart2Text = `
I. PERSON
Describe a famous person in your local area
You should say:
- Who this person is
- How you know about them
- What they are famous for
and explain why you admire this person.

II. PLACE & EVENT
Describe a quiet place you like to visit
You should say:
- Where it is
- When you usually go there
- What you do there
`;
const res2 = parseSpeakingAutoSplit({ rawText: samplePart2Text, partNumber: 2 });
assert.equal(res2.groups.length, 2);
assert.equal(res2.groups[0].topics.length, 1);
assert.equal(res2.groups[0].topics[0].questions[0].bullets.length, 4);
assert.equal(res2.groups[1].topics[0].questions[0].bullets.length, 3);

// 3. Test Part 1 plain-text auto-split
const samplePart1Text = `
Watches
1. Do you like wearing watches?
2. Have you ever received a watch as a gift?

Parks
- Do you often go to parks?
- What do people usually do in parks?
`;
const res1 = parseSpeakingAutoSplit({ rawText: samplePart1Text, partNumber: 1, defaultGroupName: 'Nhóm 1: Daily' });
assert.equal(res1.groups.length, 1);
assert.equal(res1.groups[0].topics.length, 2);
assert.equal(res1.groups[0].topics[0].name, 'Watches');
assert.equal(res1.groups[0].topics[0].questions.length, 2);
assert.equal(res1.groups[0].topics[1].name, 'Parks');
assert.equal(res1.groups[0].topics[1].questions.length, 2);

// 4. Test semantic group merge + deduplication
const existingPart3 = [
  {
    id: 'p3_g1',
    name: 'Nhóm 1: People',
    assignedClassIds: [],
    folders: [
      {
        id: 'p3_f1',
        name: 'A person you only met once recently and want to know more about',
        assignedClassIds: [],
        questions: [
          { id: 'old1', prompt: 'What can we do to leave a good impression on people we meet for the first time?' }
        ]
      }
    ]
  }
];
const merged = mergeAutoSplitIntoPartGroups(existingPart3, res3.groups, {
  mergeDuplicateFolders: true,
  partKey: 'part3'
});
assert.equal(merged.nextGroups.length, 2, 'PERSON should match existing Nhóm 1: People; II. PLACE & EVENT creates Nhóm 2');
assert.equal(merged.nextGroups[0].id, 'p3_g1');
assert.equal(merged.nextGroups[0].folders.length, 2, 'Existing topic merged + 1 new topic added');
assert.equal(merged.nextGroups[0].folders[0].questions.length, 2, 'Duplicate prompt skipped, only new prompt appended');
assert.equal(merged.mergedTopicsCount, 1);
assert.equal(merged.addedTopicsCount, 2);

// 5. Test auto-mapping into exact existing Part 3 folders (14 folders) & Part 2 folders (4 folders)
const part2Existing = [
  { id: 'p2_1', name: 'Nhóm 1: People', folders: [] },
  { id: 'p2_2', name: 'Nhóm 2: Places', folders: [] },
  { id: 'p2_3', name: 'Nhóm 3: Objects & Media', folders: [] },
  { id: 'p2_4', name: 'Nhóm 4: Events & Experiences', folders: [] }
];
const mappedP2 = mapParsedGroupsToExistingFolders(res3.groups, part2Existing);
assert.equal(mappedP2.length, 2);
assert.equal(mappedP2[0].name, 'Nhóm 1: People');
assert.equal(mappedP2[0].targetExistingGroupId, 'p2_1');
assert.equal(mappedP2[1].name, 'Nhóm 2: Places');
assert.equal(mappedP2[1].targetExistingGroupId, 'p2_2');

const part3Existing = [
  { id: 'p3_1', name: 'Nhóm 1: Education & Learning', folders: [] },
  { id: 'p3_2', name: 'Nhóm 2: Technology & AI', folders: [] },
  { id: 'p3_3', name: 'Nhóm 3: Environment & Climate', folders: [] },
  { id: 'p3_9', name: 'Nhóm 9: Travel & Tourism', folders: [] },
  { id: 'p3_12', name: 'Nhóm 12: Law & Government', folders: [] },
  { id: 'p3_14', name: 'Nhóm 14: Science, Sports & Future', folders: [] }
];
const sampleTopicsForP3 = [
  {
    id: 'g1',
    name: 'IV. OBJECT',
    topics: [
      { id: 't_law', name: 'A new law you would like to introduce', questions: [{ id: 'q1', prompt: 'Should governments enforce stricter laws?' }] },
      { id: 't_tech', name: 'Challenging technological problem', questions: [{ id: 'q2', prompt: 'Will AI replace human teachers?' }] },
      { id: 't_sport', name: 'A sportsperson that you think did so well', questions: [{ id: 'q3', prompt: 'Why are sports competitions popular?' }] }
    ]
  }
];
const mappedP3 = mapParsedGroupsToExistingFolders(sampleTopicsForP3, part3Existing);
const byExistingId = Object.fromEntries(mappedP3.map(g => [g.targetExistingGroupId, g]));
assert.ok(byExistingId.p3_12?.topics.some(t => t.id === 't_law'), 'Law topic should map to Nhóm 12: Law & Government');
assert.ok(byExistingId.p3_2?.topics.some(t => t.id === 't_tech'), 'Tech topic should map to Nhóm 2: Technology & AI');
assert.ok(byExistingId.p3_14?.topics.some(t => t.id === 't_sport'), 'Sports topic should map to Nhóm 14: Science, Sports & Future');

const mergedP3 = mergeAutoSplitIntoPartGroups(part3Existing, mappedP3, { partKey: 'part3' });
assert.equal(mergedP3.nextGroups.length, part3Existing.length, 'Should NOT create extra folders when mapped to existing folders');

// 6. Test chunked AI splitter (splitSpeakingTextIntoChunks + splitSpeakingWithAi with carry-over & dedup)
const longText = Array.from({ length: 120 }, (_, i) => `Question ${i + 1}: What do you think about topic item ${i + 1}?`).join('\n');
const chunks = splitSpeakingTextIntoChunks(longText, 1200);
assert.ok(chunks.length >= 4, 'Long text should split cleanly into multiple chunks');

const progressEvents = [];
let callCount = 0;
const aiRes = await splitSpeakingWithAi({
  rawText: 'PERSON\nA famous person\nWhy do people want to be famous?\n\n' + 'More questions...\n'.repeat(320),
  partNumber: 3,
  existingGroups: part3Existing,
  onProgress: ev => progressEvents.push(ev),
  aiCallFn: async () => {
    callCount += 1;
    if (callCount === 1) {
      return {
        parsed: {
          items: [
            {
              group: 'Nhóm 5: Society & Community',
              topic: '1. A famous person in your local area',
              part: 3,
              questions: [
                { prompt: 'Why do many people want to be famous?', bullets: [] },
                { prompt: 'Do you think fame brings more advantages or disadvantages?', bullets: [] }
              ]
            }
          ]
        }
      };
    }
    return {
      parsed: {
        items: [
          {
            group: 'Nhóm 5: Society & Community',
            topic: 'A famous person in your local area',
            part: 3,
            questions: [
              { prompt: 'Why do many people want to be famous?', bullets: [] }, // duplicate across chunk boundary
              { prompt: 'Can ordinary people become famous overnight?', bullets: [] }
            ]
          }
        ]
      }
    };
  }
});
assert.ok(progressEvents.length >= 1, 'Should emit AI chunk progress events');
assert.equal(aiRes.groups.length, 1);
assert.equal(aiRes.groups[0].topics.length, 1, 'Same topic across chunks should merge cleanly');
assert.equal(aiRes.groups[0].topics[0].name, 'A famous person in your local area', 'Should strip leading numbering from topic');
assert.equal(aiRes.groups[0].topics[0].questions.length, 3, 'Should deduplicate repeated questions across chunks');

// 7. Test AI splitter for Part 2 Cue Card + bullets
const aiP2 = await splitSpeakingWithAi({
  rawText: 'Describe a quiet place you like to visit',
  partNumber: 2,
  aiCallFn: async () => ({
    parsed: {
      items: [
        {
          group: 'Nhóm 2: Places',
          topic: 'A quiet place you like to visit',
          part: 2,
          questions: [
            {
              prompt: 'Describe a quiet place you like to visit',
              bullets: ['Where it is', 'How often you go there', 'What you do there']
            }
          ]
        }
      ]
    }
  })
});
assert.equal(aiP2.groups[0].topics[0].questions[0].bullets.length, 3);

// 8. Test deterministic multi-part splitter on a merged Part 1 + Part 2 + Part 3 document
const mergedDocText = `
PART 1
Watches
1. Do you like wearing watches?
2. Have you ever received a watch as a gift?

PART 2 & 3
I. PERSON
Describe a famous person in your local area
You should say:
- Who this person is
- How you know about them
- What they are famous for
and explain why you admire them.

Follow-up questions:
What kinds of people tend to become famous in your country?
Why do many young people want to be famous nowadays?
`;
const multiFast = parseSpeakingAutoSplitMultiPart({ rawText: mergedDocText });
assert.equal(multiFast.byPart.part1.length, 1, 'Multi-part fast splitter should extract Part 1');
assert.equal(multiFast.byPart.part1[0].topics[0].questions.length, 2);
assert.equal(multiFast.byPart.part2.length, 1, 'Multi-part fast splitter should extract Part 2 Cue Card');
assert.equal(multiFast.byPart.part2[0].topics[0].questions[0].bullets.length, 4);
assert.equal(multiFast.byPart.part3.length, 1, 'Multi-part fast splitter should extract Part 3 follow-up questions');
assert.equal(multiFast.byPart.part3[0].topics[0].questions.length, 2);

// 9. Test AI multi-part auto splitter (partNumber: 'auto')
const multiAi = await splitSpeakingWithAi({
  rawText: mergedDocText,
  partNumber: 'auto',
  aiCallFn: async () => ({
    parsed: {
      items: [
        {
          group: 'Nhóm 6: Objects & Shopping',
          topic: 'Watches',
          part: 1,
          questions: [{ prompt: 'Do you like wearing watches?', bullets: [] }]
        },
        {
          group: 'Nhóm 1: People',
          topic: 'A famous person in your local area',
          part: 2,
          questions: [
            {
              prompt: 'Describe a famous person in your local area',
              bullets: ['Who this person is', 'How you know about them']
            }
          ]
        },
        {
          group: 'Nhóm 5: Society & Community',
          topic: 'A famous person in your local area',
          part: 3,
          questions: [
            { prompt: 'What kinds of people tend to become famous in your country?', bullets: [] },
            { prompt: 'Why do many young people want to be famous nowadays?', bullets: [] }
          ]
        }
      ]
    }
  })
});
assert.equal(multiAi.byPart.part1.length, 1);
assert.equal(multiAi.byPart.part2.length, 1);
assert.equal(multiAi.byPart.part3.length, 1);
assert.equal(multiAi.byPart.part2[0].topics[0].questions[0].bullets.length, 2);
assert.equal(multiAi.byPart.part3[0].topics[0].questions.length, 2);

console.log('OK: all speakingAutoSplit unit tests passed');
