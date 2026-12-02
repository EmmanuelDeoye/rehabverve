// tools/scales.js: PHQ-9 (depression) and GAD-7 (anxiety), the two most-used screening questionnaires.
// Free to use and reproduce (developed by Drs Spitzer, Williams, Kroenke and colleagues, with an educational
// grant from Pfizer Inc.). They support a conversation; they are screening tools, not a diagnosis.

export const OPTIONS = ['Not at all', 'Several days', 'More than half the days', 'Nearly every day'];

export const SCALES = {
    phq9: {
        id: 'phq9', name: 'PHQ-9', topic: 'Mood',
        intro: 'Over the last 2 weeks, how often have you been bothered by any of the following?',
        items: [
            'Little interest or pleasure in doing things',
            'Feeling down, depressed, or hopeless',
            'Trouble falling or staying asleep, or sleeping too much',
            'Feeling tired or having little energy',
            'Poor appetite or overeating',
            'Feeling bad about yourself, or that you are a failure or have let yourself or your family down',
            'Trouble concentrating on things, such as reading or watching television',
            'Moving or speaking so slowly that other people could have noticed, or the opposite: being so fidgety or restless that you have been moving around a lot more than usual',
            'Thoughts that you would be better off dead, or of hurting yourself in some way'
        ],
        safetyItem: 8,
        max: 27,
        bands: [[4, 'Minimal'], [9, 'Mild'], [14, 'Moderate'], [19, 'Moderately severe'], [27, 'Severe']]
    },
    gad7: {
        id: 'gad7', name: 'GAD-7', topic: 'Anxiety',
        intro: 'Over the last 2 weeks, how often have you been bothered by the following problems?',
        items: [
            'Feeling nervous, anxious, or on edge',
            'Not being able to stop or control worrying',
            'Worrying too much about different things',
            'Trouble relaxing',
            'Being so restless that it is hard to sit still',
            'Becoming easily annoyed or irritable',
            'Feeling afraid, as if something awful might happen'
        ],
        safetyItem: -1,
        max: 21,
        bands: [[4, 'Minimal'], [9, 'Mild'], [14, 'Moderate'], [21, 'Severe']]
    }
};

// answers: array of 0..3 (null if skipped)
export function score(scaleId, answers) {
    const s = SCALES[scaleId];
    const total = answers.reduce((a, v) => a + (Number.isInteger(v) ? v : 0), 0);
    const band = (s.bands.find(([max]) => total <= max) || s.bands[s.bands.length - 1])[1];
    const flag = s.safetyItem >= 0 && Number(answers[s.safetyItem]) > 0;
    const answered = answers.filter(v => Number.isInteger(v)).length;
    return { total, band, flag, answered, max: s.max };
}
