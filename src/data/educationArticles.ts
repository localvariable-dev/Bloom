import type { EducationArticle } from '@/types/bloom'

export const EDUCATION_ARTICLES: EducationArticle[] = [
  {
    id: 'menstrual-cycle-basics',
    slug: 'menstrual-cycle-basics',
    title: 'Menstrual Cycle Basics: Phases, Hormones & Rhythm',
    category: 'Cycle Science',
    readTimeMinutes: 5,
    summary:
      'A clear, grounded overview of the four phases of the menstrual cycle and why cycle lengths naturally vary from person to person.',
    keyTakeaways: [
      'A typical adult cycle ranges from 21 to 35 days—28 days is only an average, not a rule.',
      'Your cycle begins on Day 1 of menstrual bleeding and ends the day before your next period starts.',
      'Tracking your own patterns over several months is far more accurate than any fixed calendar.',
    ],
    sections: [
      {
        heading: '1. Menstrual Phase (Days 1–5 approx.)',
        body: [
          'The cycle begins on the first day of your period, when the uterus sheds its lining. Estrogen and progesterone are at their lowest levels.',
          'Many people experience cramping, lower back ache, or fatigue during the first two days as prostaglandins trigger uterine contractions.',
        ],
      },
      {
        heading: '2. Follicular Phase',
        body: [
          'Overlapping with menstruation and continuing afterward, follicle-stimulating hormone (FSH) encourages follicles in the ovaries to mature.',
          'Rising estrogen thickens the uterine lining and often brings a gradual lift in energy, focus, and mood.',
        ],
      },
      {
        heading: '3. Ovulatory Window (Mid-Cycle)',
        body: [
          'A surge in luteinizing hormone (LH) triggers the release of an egg. Note that calendar apps can only estimate this window—confirming ovulation requires basal body temperature tracking, LH tests, or clinical guidance.',
        ],
      },
      {
        heading: '4. Luteal Phase',
        body: [
          'After ovulation, progesterone rises to support the uterine lining. If pregnancy does not occur, hormone levels dip toward the end of the phase, which can bring premenstrual symptoms before Day 1 begins again.',
        ],
      },
    ],
    medicalNote:
      'Educational overview only. Cycle patterns vary widely; consult a healthcare professional if you notice sudden or severe changes.',
  },
  {
    id: 'understanding-pms',
    slug: 'understanding-pms',
    title: 'Understanding PMS: Why Mood, Energy & Digestion Shift',
    category: 'PMS & Symptoms',
    readTimeMinutes: 4,
    summary:
      'Explore why bloating, breast tenderness, irritability, and sleep changes often appear in the luteal phase—and practical ways to track them.',
    keyTakeaways: [
      'PMS typically occurs in the 1–2 weeks before menstruation (the luteal phase).',
      'Progesterone slows digestion slightly, which helps explain pre-period bloating.',
      'Logging severity over 2–3 cycles helps separate occasional stress from recurring hormonal patterns.',
    ],
    sections: [
      {
        heading: 'What Drives Premenstrual Symptoms?',
        body: [
          'In the second half of your cycle, progesterone rises and then drops sharply if no pregnancy occurs. These shifts interact with brain neurotransmitters such as serotonin, influencing mood, appetite, and sleep quality.',
        ],
      },
      {
        heading: 'Common Physical & Emotional Signals',
        body: [
          'Physical signals often include bloating, breast tenderness, headaches, and fatigue. Emotional signals can include heightened sensitivity, irritability, or feeling more easily overwhelmed.',
        ],
      },
      {
        heading: 'When to Seek Extra Support',
        body: [
          'If premenstrual mood or physical symptoms consistently disrupt work, relationships, or daily life, consider sharing your symptom log with a clinician to discuss conditions such as PMDD (Premenstrual Dysphoric Disorder).',
        ],
      },
    ],
    medicalNote:
      'This guide is for self-awareness and does not diagnose PMS or PMDD. Bring your exported symptom log to a clinician for personalized care.',
  },
  {
    id: 'pcos-awareness',
    slug: 'pcos-awareness',
    title: 'PCOS Awareness: Patterns, Questions & What to Track',
    category: 'Conditions',
    readTimeMinutes: 6,
    summary:
      'An introduction to Polycystic Ovary Syndrome (PCOS), common signs that prompt evaluation, and how cycle logs support clinical conversations.',
    keyTakeaways: [
      'PCOS is a common hormonal condition that can affect cycle regularity, ovulation, and androgen levels.',
      'Not everyone with PCOS has the exact same symptoms—some experience irregular cycles, acne, or fatigue.',
      'Accurate dates of cycle start/end and symptom notes are valuable when speaking with a gynecologist or endocrinologist.',
    ],
    sections: [
      {
        heading: 'What Is PCOS?',
        body: [
          'Polycystic Ovary Syndrome involves an imbalance in reproductive hormones that can make ovulation less frequent or unpredictable. Despite the name, diagnosis does not depend on cysts alone.',
        ],
      },
      {
        heading: 'Common Signs People Notice',
        body: [
          'Signs can include cycles consistently longer than 35 days, missed periods, persistent hormonal acne, unwanted facial or body hair, scalp hair thinning, or difficulty with energy regulation.',
        ],
      },
      {
        heading: 'How Tracking Helps',
        body: [
          'Recording exact start dates, cycle intervals, and recurring symptoms gives your healthcare provider concrete timeline data rather than having to guess from memory.',
        ],
      },
    ],
    medicalNote:
      'Only a qualified healthcare provider can diagnose PCOS through medical history, lab work, and imaging.',
  },
  {
    id: 'endometriosis-awareness',
    slug: 'endometriosis-awareness',
    title: 'Endometriosis Awareness: Pain Beyond Typical Cramps',
    category: 'Conditions',
    readTimeMinutes: 5,
    summary:
      'Learn how endometriosis differs from mild menstrual cramping, why pain tracking matters, and what questions to bring to a specialist.',
    keyTakeaways: [
      'Severe, debilitating period pain that interferes with daily activities is not something you simply have to endure.',
      'Endometriosis symptoms can occur during menstruation as well as at other times in the cycle.',
      'Tracking pain severity (1–5), location, and accompanying nausea or fatigue helps build a clearer clinical picture.',
    ],
    sections: [
      {
        heading: 'Understanding Endometriosis',
        body: [
          'Endometriosis occurs when tissue similar to the lining of the uterus grows outside the uterus, leading to inflammation, pelvic pain, and sometimes heavy bleeding or digestive discomfort.',
        ],
      },
      {
        heading: 'Signals Worth Documenting',
        body: [
          'Pay attention to cramps that do not respond to standard rest or warmth, pain with bowel movements or urination during your period, chronic pelvic ache, or pronounced fatigue.',
        ],
      },
      {
        heading: 'Advocating for Yourself',
        body: [
          'Because endometriosis can take years to diagnose, bringing a dated log of pain severity and missed-activity days can help your doctor take your symptoms seriously sooner.',
        ],
      },
    ],
    medicalNote:
      'Informational resource only. If you experience severe pelvic pain, fainting, or very heavy bleeding, seek prompt medical evaluation.',
  },
  {
    id: 'period-hygiene',
    slug: 'period-hygiene',
    title: 'Period Hygiene & Comfort: Practical Everyday Care',
    category: 'Hygiene & Care',
    readTimeMinutes: 4,
    summary:
      'Evidence-based guidance on changing intervals, product choices, skin comfort, and safe habits during your menstrual flow.',
    keyTakeaways: [
      'Change pads every 4–6 hours and tampons every 4–8 hours (never exceed 8 hours).',
      'Wash menstrual cups and discs with mild, unscented soap and warm water between uses, and sanitize between cycles.',
      'Fragrance-free products and breathable cotton underwear help reduce irritation.',
    ],
    sections: [
      {
        heading: 'Choosing What Fits Your Flow',
        body: [
          'Pads, tampons, menstrual cups, discs, and period underwear each have strengths. Logging flow intensity (spotting, light, medium, heavy) helps you anticipate which days need higher absorbency.',
        ],
      },
      {
        heading: 'Safe Changing & Cleaning Habits',
        body: [
          'Always wash your hands before and after changing menstrual products. Avoid scented wipes, sprays, or douching, which can disrupt natural vaginal flora.',
        ],
      },
      {
        heading: 'Recognizing Unusual Signs',
        body: [
          'Sudden fever, dizziness, rash, or soaking through a pad or tampon every hour for several consecutive hours warrants immediate medical attention.',
        ],
      },
    ],
    medicalNote:
      'Follow product-specific manufacturer instructions and consult a clinician if you notice unusual odor, itching, or fever.',
  },
  {
    id: 'understanding-cycle-irregularity',
    slug: 'understanding-cycle-irregularity',
    title: 'Understanding Cycle Irregularity: What Shifts Your Timing',
    category: 'Irregularity',
    readTimeMinutes: 5,
    summary:
      'Why cycles sometimes arrive early or late—from stress and travel to sleep, illness, or underlying hormonal shifts.',
    keyTakeaways: [
      'Occasional variation of a few days between cycles is completely normal.',
      'Stress, illness, travel across time zones, intense training, and sleep disruption can temporarily delay ovulation.',
      'Consistent cycles shorter than 21 days, longer than 35 days, or missed periods deserve a medical check-in.',
    ],
    sections: [
      {
        heading: 'Normal Variation vs. Irregularity',
        body: [
          'Very few bodies run like a 28-day clock. A variation of 2–7 days from one cycle to the next is common, especially during adolescence, postpartum recovery, or perimenopause.',
        ],
      },
      {
        heading: 'Everyday Influences on Timing',
        body: [
          'Your hypothalamus regulates reproductive hormones and responds to stress, nutrition, sleep, and illness. A late period often reflects delayed ovulation earlier in that cycle.',
        ],
      },
      {
        heading: 'Why Custom Averages Matter',
        body: [
          'BLOOM calculates predictions from your own recorded cycle intervals rather than forcing a 28-day assumption, and highlights when your history is still building.',
        ],
      },
    ],
    medicalNote:
      'If you miss three or more periods in a row or experience bleeding between periods, consult a healthcare professional.',
  },
]
