// ORIGINAL HSK 1 practice questions written for this app. NOT official HSK questions.
// Format: official HSK 3.0 Level 1 sample paper, Reading Part 1 (questions 21–25): six pictures,
// a worked example (例如) and five sentences.
// Status: checked by the author (Claude) against the HSK 1 word and character lists. Not yet reviewed by a native speaker.
// Pictures: free photos under the Unsplash License, registered with their credits in src/content/media.ts.
import { inGroup, pictureGroup, type PracticeSet } from '../types';

const group = pictureGroup(
  'h1-p1a',
  [
    { key: 'A', text: '', image: 'unsplash-H9lg5Noj660' }, // doctor
    { key: 'B', text: '', image: 'unsplash-XqXJJhK-c08' }, // reading (the example)
    { key: 'C', text: '', image: 'unsplash-_nH987exGkM' }, // plane
    { key: 'D', text: '', image: 'unsplash-ozHMc88WgcI' }, // eating
    { key: 'E', text: '', image: 'unsplash-8e2gal_GIE8' }, // driving
    { key: 'F', text: '', image: 'unsplash-qO-PIF84Vxg' }, // little dog
  ],
  { prompt: '她在看书。', pinyin: 'Tā zài kàn shū.', answer: 'B' },
);

const questions = inGroup(
  group,
  [
    {
      id: 'h1-p1a-r1-1', prompt: '爸爸在开车。', pinyin: 'Bàba zài kāichē.', correctAnswer: 'E',
      explanation: '开车 means "to drive (a car)", and 在 before a verb shows it is happening now: "Dad is driving." Picture E.',
    },
    {
      id: 'h1-p1a-r1-2', prompt: '我坐飞机去北京。', pinyin: 'Wǒ zuò fēijī qù Běijīng.', correctAnswer: 'C',
      explanation: '坐飞机 means "to take a plane" (坐 is used for riding in planes, cars and buses): "I\'m flying to Beijing." Picture C.',
    },
    {
      id: 'h1-p1a-r1-3', prompt: '我家有一只小狗。', pinyin: 'Wǒ jiā yǒu yì zhī xiǎo gǒu.', correctAnswer: 'F',
      explanation: '只 (zhī) is the measure word for many animals: 一只小狗 is "a little dog". Picture F.',
    },
    {
      id: 'h1-p1a-r1-4', prompt: '我是医生，我在医院工作。', pinyin: 'Wǒ shì yīshēng, wǒ zài yīyuàn gōngzuò.', correctAnswer: 'A',
      explanation: '医生 is "doctor" and 医院 is "hospital". Here 在 means "at": 在医院工作 is "work at a hospital". Picture A.',
    },
    {
      id: 'h1-p1a-r1-5', prompt: '她在吃饭。', pinyin: 'Tā zài chīfàn.', correctAnswer: 'D',
      explanation: '吃饭 means "to eat (a meal)", and 在 shows the action is happening now: "She is eating." Picture D.',
    },
  ],
  1,
);

export const H1_PICTURES_A: PracticeSet = { id: 'p1a', level: 1, title: 'Picture set 1', groups: [group], questions };
