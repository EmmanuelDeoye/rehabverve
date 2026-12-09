'use strict';
// City landing pages and service pages. Neighbourhood names are real, well-known areas; no claims are made
// about how many professionals are listed (the build adds live counts from the database when it can).

const CITIES = [
    { slug: 'lagos', name: 'Lagos', state: 'Lagos State', country: 'Nigeria', areas: ['Ikeja', 'Lekki', 'Victoria Island', 'Ikoyi', 'Yaba', 'Surulere', 'Ogba', 'Ajah', 'Maryland', 'Festac', 'Gbagada', 'Magodo'],
      blurb: 'Lagos has the largest concentration of therapists and rehabilitation centers in Nigeria, and traffic makes home visits and online sessions especially useful. Many professionals cover several parts of the Mainland and the Island, so check the areas covered on each profile.' },
    { slug: 'abuja', name: 'Abuja', state: 'Federal Capital Territory', country: 'Nigeria', areas: ['Wuse', 'Garki', 'Maitama', 'Asokoro', 'Gwarinpa', 'Jabi', 'Utako', 'Kubwa', 'Lugbe', 'Apo'],
      blurb: 'In Abuja you can find therapists in the city center, the Phase districts and the satellite towns. Many professionals offer home visits across the FCT as well as online sessions, which suits busy families and government workers.' },
    { slug: 'port-harcourt', name: 'Port Harcourt', state: 'Rivers State', country: 'Nigeria', areas: ['GRA', 'Trans-Amadi', 'Rumuola', 'Rumuokoro', 'Eliozu', 'Diobu', 'Woji', 'Peter Odili Road'],
      blurb: 'Port Harcourt families can find physiotherapists, occupational therapists, counsellors and child development specialists across the GRA, Trans-Amadi and surrounding areas, with online therapy as an option for those further out.' },
    { slug: 'ibadan', name: 'Ibadan', state: 'Oyo State', country: 'Nigeria', areas: ['Bodija', 'Ring Road', 'Agodi', 'Challenge', 'Akobo', 'Iyaganku', 'Oluyole', 'Mokola'],
      blurb: 'Ibadan is a growing hub for rehabilitation and mental health care, with services near the teaching hospital area and across the city. Compare therapists by fees, areas covered and whether they offer home visits.' },
    { slug: 'kano', name: 'Kano', state: 'Kano State', country: 'Nigeria', areas: ['Nassarawa GRA', 'Bompai', 'Sabon Gari', 'Fagge', 'Gwale', 'Tarauni'],
      blurb: 'In Kano, therapists, counsellors and special educators serve families across the city. Online sessions help families reach professionals who may not be nearby, and many therapists can work in Hausa as well as English.' },
    { slug: 'enugu', name: 'Enugu', state: 'Enugu State', country: 'Nigeria', areas: ['Independence Layout', 'GRA', 'Uwani', 'Trans-Ekulu', 'Abakpa', 'New Haven', 'Ogui'],
      blurb: 'Families in Enugu and the South-East can find occupational therapists, physiotherapists, speech therapists and counsellors, and combine clinic visits with online sessions between appointments.' },
    { slug: 'kaduna', name: 'Kaduna', state: 'Kaduna State', country: 'Nigeria', areas: ['Barnawa', 'Ungwan Rimi', 'Kawo', 'Malali', 'Sabon Tasha', 'Rigasa'],
      blurb: 'Kaduna families can use RehabVerve to find therapists, special educators and counsellors, and to book online therapy when a specialist is not nearby.' },
    { slug: 'benin-city', name: 'Benin City', state: 'Edo State', country: 'Nigeria', areas: ['GRA', 'Ugbowo', 'Ikpoba Hill', 'Sapele Road', 'Airport Road', 'Uselu'],
      blurb: 'In Benin City you can compare physiotherapists, occupational therapists, psychologists and child development specialists, and choose clinic, home or online sessions.' },
    { slug: 'accra', name: 'Accra', state: 'Greater Accra', country: 'Ghana', areas: ['East Legon', 'Osu', 'Cantonments', 'Airport Residential', 'Tema', 'Madina', 'Spintex', 'Dansoman'],
      blurb: 'RehabVerve serves families across Africa. In Accra, look for therapists, counsellors and rehabilitation services by area, or book online therapy from anywhere in Ghana.' },
    { slug: 'nairobi', name: 'Nairobi', state: 'Nairobi County', country: 'Kenya', areas: ['Westlands', 'Kilimani', 'Karen', 'Lavington', 'Parklands', 'South B', 'Kileleshwa', 'Embakasi'],
      blurb: 'In Nairobi, find therapists, counsellors and child development specialists, or book private online therapy from anywhere in Kenya.' }
];

const SERVICES = [
    {
        slug: 'online-therapy', name: 'Online therapy', route: '#/teletherapy',
        title: 'Online Therapy in Nigeria — Private Video Counselling',
        desc: 'Private online therapy in Nigeria for anxiety, depression, trauma, substance use, ADHD and autism. Verified therapists, evenings and weekends, from any device.',
        h1: 'Private online therapy in Nigeria',
        intro: 'Talk to a licensed therapist by video from your phone or laptop, in a private place that suits you. RehabVerve online therapy focuses on mental health, behaviour and substance use, for individuals, couples, families, children and teenagers, with evening and weekend appointments.',
        sections: [
            { h: 'What online therapy can help with', ul: ['Depression, anxiety, stress and burnout', 'Trauma, grief and big life changes', 'Alcohol, cannabis, tramadol, codeine and other substance use', 'ADHD, autism and behaviour support for children and parents', 'Relationship, couples and family difficulties', 'Sleep, worry and low motivation'] },
            { h: 'How it works', ol: ['Choose a service or take the private three-minute intake, which includes a safety check.', 'Our team matches you with a suitable licensed professional, or you can pick one yourself.', 'Meet by secure video at a time that suits you, with follow-up between sessions.', 'Review progress together and adjust the plan.'] },
            { h: 'Is online therapy right for me?', p: 'For many people with depression, anxiety, stress, trauma and substance use, therapy by video works as well as meeting in person. It is not an emergency service: if you or someone else is in immediate danger, or you are thinking about harming yourself, call 112 (Nigeria) or your local emergency number, or go to the nearest hospital.' },
            { h: 'Stopping substances safely', p: 'Do not stop alcohol, sleeping pills, tramadol, codeine or opioids suddenly on your own: it can be dangerous. Speak to a doctor first. Therapy can run alongside medical care, and you do not need to stop using before you start.' }
        ],
        faqs: [['How much does online therapy cost?', 'RehabVerve shows plan prices on the online therapy page, and professionals set their own fees on their profiles. Plans start with a single starter session and include monthly packages.'], ['Is online therapy confidential?', 'Yes. Only you, the RehabVerve care team and your therapist see your booking and intake, and nothing is recorded without your agreement. Join from a private place.'], ['Do I need an account?', 'You can look around and read information without one. A free account lets you follow your bookings.'], ['Can I use online therapy if I live outside Nigeria?', 'Yes. Many of our professionals take clients from anywhere online; check each profile for the countries covered.']],
        cta: { label: 'Book online therapy', href: '/#/teletherapy' }
    },
    {
        slug: 'home-visit-therapy', name: 'Home visit therapy', route: '#/professionals?mode=home',
        title: 'Home Visit Physiotherapy & Therapy in Nigeria',
        desc: 'Book home visit physiotherapy, occupational therapy, speech therapy and nursing in Nigeria. Compare verified professionals who come to you.',
        h1: 'Home visit therapy in Nigeria',
        intro: 'Therapy at home saves travel, suits people who find it hard to leave the house and lets the therapist see the real environment. Compare verified professionals who offer home visits and see which areas they cover and what they charge.',
        sections: [
            { h: 'Who offers home visits', ul: ['Physiotherapists for back pain, stroke, post-surgery and children', 'Occupational therapists for daily living, home safety and child development', 'Speech and language therapists for children and adults', 'Rehabilitation and home care nurses for wound care and long-term care', 'Behaviour therapists for parent coaching at home'] },
            { h: 'Why choose a home visit', ul: ['No travelling, which helps after surgery, stroke or in heavy traffic', 'The therapist can adapt your own space, equipment and routines', 'Family members can learn alongside you', 'Often easier for children, who are more relaxed at home'] },
            { h: 'How to book', ol: ['Open the professionals directory and choose “Home” under how you want care.', 'Filter by your area, budget and the type of professional.', 'Open a profile to see the areas they cover and fees per visit, then book.'] }
        ],
        faqs: [['How much does a home visit cost?', 'Each professional sets their own fee per visit, shown on their profile. Home visits can cost more than clinic sessions because of travel time, so check what is included.'], ['Which areas are covered?', 'It differs by professional. Each profile lists the states and areas they cover, and you can filter by your location.'], ['Is a home visit safe?', 'Check that the professional is verified, read reviews and agree the time and fee before the visit. Let someone at home know when to expect them.']],
        cta: { label: 'Find home-visit professionals', href: '/#/professionals?mode=home' }
    },
    {
        slug: 'kids-online-classes', name: 'Online classes for children', route: '#/classes',
        title: 'Online Classes for Kids with Special Needs — Nigeria',
        desc: 'Small live online classes and private tutors for children with learning differences, autism and speech needs. Taught by trained educators, from home or abroad.',
        h1: 'Online classes and tutoring for children',
        intro: 'RehabVerve lists small live online classes and private tutors for children who learn differently. Classes are taught by trained special educators and therapists, with assignments, feedback and a joining link once your child’s place is confirmed.',
        sections: [
            { h: 'Subjects and skills', ul: ['Reading and writing', 'Numeracy and maths', 'Speech and language', 'Social skills and life skills', 'Sign language and braille', 'Homework support and exam preparation'] },
            { h: 'How classes work', ol: ['Browse classes by subject and age and choose one that fits.', 'Request a place; the tutor confirms and shares the joining link.', 'Your child joins live from home or abroad, completes assignments and receives feedback.'] },
            { h: 'Private tutors', p: 'If you prefer one-to-one lessons, request a private tutor and we will help find someone with the right experience for your child’s needs.' }
        ],
        faqs: [['What ages do classes cover?', 'Classes are listed by age group, from under five to teenagers, plus classes for all ages.'], ['Do children need special equipment?', 'A phone, tablet or computer with internet and a quiet place to sit are usually enough.'], ['Can children outside Nigeria join?', 'Yes. Classes are online, so children can join from anywhere.']],
        cta: { label: 'Browse online classes', href: '/#/classes' }
    },
    {
        slug: 'rehabilitation-centers', name: 'Rehabilitation centers', route: '#/centers',
        title: 'Rehabilitation Centers in Nigeria — Compare & Book',
        desc: 'Find rehabilitation centers, mental health clinics, hospitals, special schools and mobile rehab services across Nigeria. Compare and contact them.',
        h1: 'Rehabilitation centers and clinics in Nigeria',
        intro: 'Find rehabilitation centers, hospitals and clinics, special schools, home-care teams and mobile rehabilitation services across Nigeria and Africa. See what each center offers, where it is and how to reach it.',
        sections: [
            { h: 'Types of centers', ul: ['Rehabilitation centers for physical and neurological recovery', 'Mental health clinics and substance use treatment centers', 'Hospitals and clinics with therapy departments', 'Special schools and child development centers', 'Home care providers and mobile rehabilitation services', 'Assistive technology and equipment suppliers'] },
            { h: 'How to choose a center', ul: ['Check that the center is verified and read reviews', 'Ask which professionals work there and their registration', 'Ask about assessments, programme length and fees', 'Visit or request a video tour where possible', 'Find out how families are involved and what follow-up is offered'] }
        ],
        faqs: [['How do I know a center is reputable?', 'Look for the Verified badge, ask for registration and licensing details, read reviews, and visit if you can.'], ['Do centers offer online sessions?', 'Some do. Each listing shows how the center works: on site, mobile or home visits, and online.'], ['Can I list my center?', 'Yes. Join the network as a center or mobile service; our team verifies your details before the listing goes live.']],
        cta: { label: 'Browse centers', href: '/#/centers' }
    },
    {
        slug: 'ai-health-check', name: 'Free AI health check', route: '#/assessment',
        title: 'Free AI Health & Wellbeing Check — Rehab & Mental Health',
        desc: 'Answer a guided questionnaire and get a summary with the types of professionals to see. A free AI check for rehabilitation and mental health. Not a diagnosis.',
        h1: 'Free AI health and wellbeing check',
        intro: 'Choose an area (such as mental health, substance use, child development or physical health) and a type of professional, answer a guided questionnaire and receive a clear summary with suggestions on who to see. It is a starting point, not a diagnosis.',
        sections: [
            { h: 'How it works', ol: ['Enter a few basic details and your main concern.', 'Choose the area and the type of professional you would like to hear from.', 'Answer the questionnaire the AI creates for you.', 'Receive a plain-language summary with suggested next steps and the kinds of specialists to see.'] },
            { h: 'Important', p: 'This check supports, and does not replace, an assessment by a qualified professional. If you are in danger or thinking about harming yourself, call 112 (Nigeria) or your local emergency number, or go to the nearest hospital. Your answers are confidential.' }
        ],
        faqs: [['Is the AI check free?', 'Yes, with a free account.'], ['Can it diagnose me?', 'No. It gives general information and suggestions. Only a qualified professional can diagnose.'], ['What happens to my answers?', 'They are used to create your summary and are kept private. You can save the result on your own device.']],
        cta: { label: 'Start the free check', href: '/#/assessment' }
    }
];

module.exports = { CITIES, SERVICES };
