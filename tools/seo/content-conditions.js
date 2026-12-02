'use strict';
// Condition guides. General information for families; not a diagnosis or medical advice.
// `helps` links to professional pages by slug (see content-disciplines.js).
const URGENT_STROKE = 'Call 112 or go to hospital immediately if someone has sudden face drooping, arm weakness or slurred speech. Rehabilitation starts after the emergency has been treated.';

module.exports = [
    {
        slug: 'stroke-rehabilitation', name: 'Stroke rehabilitation',
        title: 'Stroke Rehabilitation in Nigeria — Therapists & Home Care',
        desc: 'Stroke recovery in Nigeria: how physiotherapy, occupational therapy and speech therapy help, and how to find verified therapists for home or clinic care.',
        h1: 'Stroke rehabilitation in Nigeria: who can help',
        intro: 'After a stroke, the right rehabilitation can make a big difference to walking, using the arm and hand, speaking, swallowing and getting back to daily life. Recovery is usually a team effort, and starting early with a plan matters. RehabVerve helps you find verified therapists who can see you at home, in a clinic or online.',
        signs: ['Weakness or heaviness on one side of the body', 'Difficulty walking, balancing or using the arm and hand', 'Slurred speech, trouble finding words or understanding', 'Coughing or choking when eating or drinking', 'Tiredness, low mood or memory and attention difficulties'],
        helps: [['physiotherapists', 'work on walking, balance, strength and safe movement'], ['occupational-therapists', 'retrain arm and hand use and everyday tasks such as washing, dressing and cooking'], ['speech-therapists', 'help with speech, language and swallowing'], ['rehabilitation-nurses', 'give nursing care and teach family caregivers at home'], ['rehabilitation-doctors', 'manage medicines, blood pressure and other medical needs']],
        approach: 'Therapy usually starts with an assessment of what has changed, then focuses on goals that matter to you, such as walking to the toilet, feeding yourself or having a conversation. Short, regular practice at home works best, and family members are often trained to help safely. Progress can continue for months or longer, so ask your therapist how to keep improving.',
        urgent: URGENT_STROKE,
        faqs: [['When should stroke rehabilitation start?', 'As soon as the person is medically stable, usually within days. Early, regular practice is linked with better recovery, so ask the hospital team when therapy can begin and book home therapy before discharge.'], ['Can stroke rehabilitation be done at home?', 'Yes. Many physiotherapists, occupational therapists, speech therapists and nurses visit at home, which also lets them adapt the home and train the family.'], ['How long does recovery take?', 'It varies with the type and severity of the stroke. Many people improve most in the first months, and some continue to improve for years with practice. Your therapists can set realistic goals and review them regularly.']]
    },
    {
        slug: 'cerebral-palsy', name: 'Cerebral palsy',
        title: 'Cerebral Palsy Therapy in Nigeria — Find Specialists',
        desc: 'Cerebral palsy therapy in Nigeria: physiotherapy, occupational therapy, speech therapy and braces. Find verified specialists for children near you.',
        h1: 'Cerebral palsy therapy in Nigeria',
        intro: 'Cerebral palsy affects movement, posture and sometimes speech, feeding and learning. Therapy from early childhood helps children get the most from their abilities and helps families with daily care. Find verified therapists and equipment providers who work with children with cerebral palsy.',
        signs: ['Stiff or floppy muscles', 'Delay in sitting, crawling or walking', 'Using one side of the body more than the other', 'Difficulty with feeding, drooling or speech', 'Poor balance and coordination'],
        helps: [['physiotherapists', 'support movement, posture, strength and walking'], ['occupational-therapists', 'help with hand use, play, dressing, feeding and school tasks'], ['speech-therapists', 'help with communication, feeding and swallowing'], ['prosthetists-orthotists', 'provide braces, splints and supportive footwear'], ['special-educators', 'support learning at school and home']],
        approach: 'Children usually see a small team who agree goals with the family and teach exercises and positioning to use every day. Therapists also advise on seating, standing frames, walking aids and braces. The aim is more independence and comfort, not “fixing” the child.',
        urgent: '',
        faqs: [['At what age should therapy start?', 'As early as possible. If a baby is late to roll, sit or crawl, or muscles feel unusually stiff or floppy, ask a doctor or paediatric therapist for an assessment rather than waiting.'], ['Does a child with cerebral palsy need several therapists?', 'Often yes. Physiotherapy, occupational therapy and speech therapy address different areas, and parents are an essential part of the team.'], ['Can therapy be done at home?', 'Yes. Home visits and online coaching help parents practise during daily routines such as dressing, feeding and play.']]
    },
    {
        slug: 'autism', name: 'Autism',
        title: 'Autism Therapy in Nigeria — Specialists for Children & Adults',
        desc: 'Autism support in Nigeria: occupational, speech and behaviour therapy, special education and parent coaching. Find verified specialists near you.',
        h1: 'Autism therapy and support in Nigeria',
        intro: 'Autistic children and adults communicate, learn and experience the world differently. Support from the right professionals helps with communication, daily skills, sensory needs, behaviour and learning, and it helps families feel confident. Find verified specialists on RehabVerve and book online or in person.',
        signs: ['Limited eye contact or response to name', 'Delayed or unusual speech and language', 'Repetitive movements or strong need for routine', 'Sensitivity to sounds, lights, textures or foods', 'Difficulty with social interaction and changes']
        , helps: [['occupational-therapists', 'support sensory needs, play, self-care and school skills'], ['speech-therapists', 'build communication, language and social interaction'], ['behaviour-therapists', 'teach skills and write positive behaviour support plans'], ['special-educators', 'adapt learning and prepare for school'], ['psychologists-counsellors', 'support emotional wellbeing and assessment']],
        approach: 'Good support is individual: it builds on strengths, respects the person’s way of communicating and focuses on skills that make daily life easier. Parents and teachers are coached to use the same strategies, and progress is reviewed regularly.',
        urgent: '',
        faqs: [['How do I get an autism assessment?', 'Start with your doctor or a developmental paediatrician or psychologist. A formal diagnosis helps schools and services, but you can begin therapy for communication, sensory and behaviour needs while you wait.'], ['Which therapist should we see first?', 'It depends on your child’s needs. Many families start with speech therapy or occupational therapy, and add behaviour support. A first conversation with a therapist can help you decide.'], ['Is online therapy suitable for autistic children?', 'Often, especially parent coaching and speech or behaviour support in the home. Some children also benefit from in-person sessions, so ask the professional what suits your child.']]
    },
    {
        slug: 'adhd', name: 'ADHD',
        title: 'ADHD Support in Nigeria — Therapy & Parent Coaching',
        desc: 'ADHD support in Nigeria: behaviour therapy, psychology, occupational therapy and learning support. Find verified specialists for children and adults.',
        h1: 'ADHD support in Nigeria: therapy and coaching',
        intro: 'ADHD (attention-deficit/hyperactivity disorder) affects focus, impulse control and activity levels in children and adults. Understanding, routines, skills coaching and, when a doctor advises, medicines can help. Find verified professionals for assessment, therapy and parent coaching.',
        signs: ['Difficulty staying focused or finishing tasks', 'Restlessness and constant movement', 'Acting or speaking without thinking', 'Forgetfulness and disorganisation', 'Struggling at school or work despite effort'],
        helps: [['psychologists-counsellors', 'assess, explain and teach coping strategies'], ['behaviour-therapists', 'build routines and reduce difficult behaviour at home and school'], ['occupational-therapists', 'support organisation, handwriting and sensory regulation'], ['special-educators', 'adapt learning and exam support'], ['rehabilitation-doctors', 'diagnose and decide on medicines where appropriate']],
        approach: 'Support is usually a mix of understanding the child’s strengths, predictable routines, coaching for parents and teachers, and skills for attention and self-control. Some people benefit from medicine prescribed by a doctor; talk therapy and practical strategies remain important either way.',
        urgent: '',
        faqs: [['Is ADHD only a childhood condition?', 'No. Many children with ADHD grow into adults with ADHD, and some adults are diagnosed for the first time. Support for adults focuses on organisation, routines, work and relationships.'], ['Can therapy help without medicine?', 'Yes. Parent coaching, behaviour strategies and skills training help many people. A doctor can advise whether medicine would also be useful.'], ['How do I start?', 'Book a conversation with a psychologist or behaviour therapist to discuss your concerns, and ask your doctor about a formal assessment if needed.']]
    },
    {
        slug: 'speech-delay-children', name: 'Speech and language delay in children',
        title: 'Speech Delay in Children — Speech Therapy in Nigeria',
        desc: 'Late talking or unclear speech in your child? Learn the signs and find verified speech and language therapists in Nigeria, online or in person.',
        h1: 'Speech and language delay in children',
        intro: 'Children learn to talk at different speeds, but some need extra help. Early speech and language therapy can make talking, learning and friendships easier. If you are worried about your child’s speech, you can talk to a verified speech therapist on RehabVerve.',
        signs: ['Few or no words by around 18 months', 'Not joining two words by around 2 years', 'Very hard to understand by around 3 years', 'Not following simple instructions', 'Frustration when they cannot make themselves understood'],
        helps: [['speech-therapists', 'assess speech and language and coach parents'], ['audiologists', 'check hearing, which affects speech'], ['occupational-therapists', 'support play and sensory needs that affect communication'], ['behaviour-therapists', 'support communication and behaviour together'], ['special-educators', 'help preparing for school']],
        approach: 'Therapy is play-based and involves the parent: talking, reading and playing in ways that grow language every day. A hearing test is often part of the first steps, because hearing problems can delay speech.',
        urgent: '',
        faqs: [['Will my child grow out of it?', 'Some late talkers catch up, but it is hard to tell which ones will. An assessment gives you a clear answer, and starting therapy early rarely does harm.'], ['Does speech delay mean autism?', 'Not necessarily. Speech delay has many causes, including hearing loss. A speech and language therapist or paediatrician can help you understand your child’s needs.'], ['What can I do at home?', 'Talk about what you are doing, read and sing together, give your child time to answer and avoid correcting; add a word to what they say. Your therapist will give specific activities.']]
    },
    {
        slug: 'depression', name: 'Depression',
        title: 'Depression Counselling in Nigeria — Online Therapy',
        desc: 'Depression counselling in Nigeria: find verified psychologists and counsellors for private online or in-person therapy. Learn the signs and when to get help.',
        h1: 'Depression counselling in Nigeria',
        intro: 'Depression is more than feeling sad: it can drain energy, sleep, appetite and interest in life. It is common, it is treatable, and you do not have to cope alone. Talk to a verified psychologist or counsellor privately online or in person.',
        signs: ['Low mood most days, or feeling empty', 'Losing interest in things you used to enjoy', 'Changes in sleep or appetite', 'Tiredness and trouble concentrating', 'Feeling worthless, guilty or hopeless']
        , helps: [['psychologists-counsellors', 'offer talking therapy such as CBT to understand and change what keeps depression going'], ['rehabilitation-doctors', 'assess physical causes and prescribe medicines when appropriate'], ['social-workers', 'help with practical and family stress'], ['pharmacists', 'explain medicines and side effects']],
        approach: 'Talking therapy helps you spot unhelpful thoughts, restart activities that lift mood and build coping skills. Some people also benefit from medicines prescribed by a doctor. Exercise, regular routines and talking to people you trust all help.',
        urgent: 'If you are thinking about harming yourself or ending your life, call 112 (Nigeria) or your local emergency number now, or go to the nearest hospital and stay with someone you trust.',
        faqs: [['How do I know if I need therapy?', 'If low mood, worry or loss of interest has lasted more than two weeks and is affecting daily life, it is a good time to talk to a professional. You can start with a single conversation.'], ['Is online therapy confidential?', 'Yes. Choose a private space and a trusted connection. Your therapist keeps what you share confidential, apart from rare situations where someone is at serious risk.'], ['Do I need medicine?', 'Not everyone does. A doctor can assess whether medicine is right for you. Many people improve with therapy alone.']]
    },
    {
        slug: 'anxiety', name: 'Anxiety and panic',
        title: 'Anxiety & Panic Therapy in Nigeria — Online or In Person',
        desc: 'Anxiety and panic support in Nigeria: private therapy with verified psychologists and counsellors. Learn the signs and what helps.',
        h1: 'Anxiety and panic: therapy in Nigeria',
        intro: 'Anxiety can feel like constant worry, a racing heart or a sudden wave of panic. It is very common and very treatable. A verified psychologist or counsellor can help you understand it and learn skills that work.',
        signs: ['Constant worry that is hard to switch off', 'Racing heart, breathlessness, sweating or dizziness', 'Sudden panic attacks', 'Avoiding places, people or situations', 'Poor sleep, tension and irritability'],
        helps: [['psychologists-counsellors', 'teach CBT skills, breathing and gradual exposure'], ['rehabilitation-doctors', 'rule out physical causes and advise on medicines'], ['behaviour-therapists', 'support children and teenagers with anxiety-related behaviour'], ['occupational-therapists', 'build routines, rest and coping strategies']],
        approach: 'Therapy helps you notice what triggers anxiety, understand the body’s alarm response and face fears step by step. Regular sleep, movement and limiting caffeine and alcohol help too. If symptoms are severe, a doctor can advise on additional treatment.',
        urgent: 'If you have chest pain or trouble breathing, get medical help at once. If you feel unsafe, call 112 or go to the nearest hospital.',
        faqs: [['Is a panic attack dangerous?', 'Panic attacks are frightening but not harmful in themselves. Chest pain or breathing difficulty should still be checked by a doctor the first time, to rule out other causes.'], ['How long does therapy take?', 'Many people notice improvement within a few weeks of regular sessions, and a typical course is six to twelve sessions, depending on your needs.'], ['Can children have anxiety?', 'Yes. In children it may look like stomach aches, tantrums, clinginess or school refusal. A child psychologist or behaviour therapist can help.']]
    },
    {
        slug: 'trauma-ptsd', name: 'Trauma and PTSD',
        title: 'Trauma & PTSD Therapy in Nigeria — Private Online Support',
        desc: 'Trauma and PTSD therapy in Nigeria: safe, paced support from verified psychologists and counsellors, online or in person.',
        h1: 'Trauma and PTSD: finding safe therapy in Nigeria',
        intro: 'After a frightening or painful experience, it is normal to feel shaken. If memories, nightmares or fear are not easing, trauma-focused therapy can help. You can start by talking to a verified psychologist or counsellor, at your own pace.',
        signs: ['Distressing memories, nightmares or flashbacks', 'Avoiding reminders of what happened', 'Feeling constantly on edge or easily startled', 'Numbness or feeling cut off from others', 'Guilt, shame or anger']
        , helps: [['psychologists-counsellors', 'provide trauma-focused therapy at a safe pace'], ['rehabilitation-doctors', 'assess sleep, anxiety and physical symptoms'], ['social-workers', 'help with safety, family and practical support']],
        approach: 'Good trauma therapy begins with safety and trust, teaches ways to calm the body and mind, and only when you are ready works on the memories themselves. You stay in control of how fast you go.',
        urgent: 'If you or someone else is in immediate danger, call 112 or go to the nearest hospital. If you are thinking about suicide, reach out to someone you trust now.',
        faqs: [['How do I know if it is PTSD?', 'Only a qualified professional can say. If distress has lasted more than a month and is affecting your life, it is worth a conversation.'], ['Do I have to talk about everything?', 'No. A good therapist lets you set the pace and begins with safety and coping skills.'], ['Can children be helped?', 'Yes. Children and teenagers can be helped with age-appropriate therapy that also involves their parents or caregivers.']]
    },
    {
        slug: 'substance-use-recovery', name: 'Substance use and recovery',
        title: 'Substance Use & Addiction Counselling in Nigeria — Private',
        desc: 'Private addiction and substance use counselling in Nigeria: alcohol, cannabis, tramadol, codeine and more. Verified counsellors, online or in person.',
        h1: 'Substance use and recovery support in Nigeria',
        intro: 'Alcohol, cannabis, tramadol, codeine and other substances can take hold in ways that are hard to talk about. Help is available without judgement, and you do not have to stop before you start. Talk privately to a verified counsellor or psychologist, or look for a rehabilitation center.',
        signs: ['Using more than you meant to, or finding it hard to cut down', 'Needing more to get the same effect', 'Using to cope with stress, pain or low mood', 'Problems at work, school or in relationships', 'Feeling unwell when you stop']
        , helps: [['psychologists-counsellors', 'provide counselling, relapse-prevention and coping skills'], ['rehabilitation-doctors', 'guide safe withdrawal and treat related health problems'], ['social-workers', 'support families and practical recovery needs'], ['pharmacists', 'advise on safe use of medicines that can cause dependence']],
        approach: 'Recovery is different for everyone. Counselling helps you understand your use, set your own goals and build skills to cope without it. Family sessions can repair trust. Some people also need medical care or a residential program. Relapse is common and not a failure: it is a signal to adjust the plan.',
        urgent: 'Stopping alcohol, sleeping pills, tramadol, codeine or opioids suddenly can be dangerous and can cause seizures or serious withdrawal. See a doctor before you stop. For an overdose or severe symptoms, call 112 or go to the nearest hospital.',
        faqs: [['Do I have to stop before I start therapy?', 'No. You can start therapy while you are still using. Do not stop suddenly on your own if you use alcohol, sleeping pills, tramadol, codeine or opioids; see a doctor first.'], ['I am worried about someone else’s use. What can I do?', 'You can book support for yourself as a family member. A counsellor can help you set healthy limits, communicate without conflict and look after your own wellbeing.'], ['Is it confidential?', 'Yes. Counsellors keep what you share confidential, apart from rare situations where someone is at serious risk.']]
    },
    {
        slug: 'low-back-pain', name: 'Low back pain',
        title: 'Low Back Pain Physiotherapy in Nigeria — Home Visits',
        desc: 'Back pain treatment in Nigeria: how physiotherapy helps, when to see a doctor, and how to book verified physiotherapists for clinic or home visits.',
        h1: 'Low back pain: physiotherapy in Nigeria',
        intro: 'Low back pain is one of the most common reasons people look for physiotherapy. Most back pain improves, and staying active with guidance usually helps more than rest. A verified physiotherapist can find what is driving your pain and give you a plan.',
        signs: ['Pain across the lower back, sometimes spreading to the buttock or leg', 'Stiffness in the morning or after sitting', 'Pain with bending, lifting or long drives', 'Muscle spasm', 'Pain that worsens with a particular movement'],
        helps: [['physiotherapists', 'assess the cause, treat pain and teach exercises and posture'], ['rehabilitation-doctors', 'rule out serious causes and prescribe medicine or scans if needed'], ['occupational-therapists', 'advise on safer ways to do work, lifting and household tasks']],
        approach: 'Treatment commonly combines gentle movement, strengthening, hands-on techniques and advice on posture, lifting and work. Staying active and returning to normal activity gradually is usually advised.',
        urgent: 'See a doctor urgently if back pain comes with weakness or numbness in the legs, loss of control of bladder or bowel, fever, or follows a significant injury.',
        faqs: [['How many sessions will I need?', 'It depends on the cause and how long you have had pain. Many people improve within a few sessions, and your physiotherapist will tell you what to expect after the first assessment.'], ['Should I rest or keep moving?', 'Gentle movement is usually better than prolonged bed rest. Your physiotherapist will advise what is right for you.'], ['Can I have physiotherapy at home?', 'Yes. Many physiotherapists offer home visits; filter for home visits near you on RehabVerve.']]
    },
    {
        slug: 'spinal-cord-injury', name: 'Spinal cord injury',
        title: 'Spinal Cord Injury Rehabilitation in Nigeria',
        desc: 'Spinal cord injury rehabilitation in Nigeria: physiotherapy, occupational therapy, nursing, equipment and caregiver support. Find verified specialists.',
        h1: 'Spinal cord injury rehabilitation in Nigeria',
        intro: 'A spinal cord injury changes how the body moves and feels, and rehabilitation helps people gain as much independence as possible and prevent complications. Recovery involves a team, including therapists, nurses, doctors and equipment providers.',
        signs: ['Loss or reduced movement in arms or legs', 'Changes in sensation', 'Difficulty with bladder or bowel control', 'Risk of pressure sores and muscle tightness', 'Needing help with transfers, washing and dressing'],
        helps: [['physiotherapists', 'work on strength, transfers, standing and walking where possible'], ['occupational-therapists', 'teach daily skills, adapt the home and recommend equipment'], ['rehabilitation-nurses', 'provide skin, bladder and bowel care and train caregivers'], ['prosthetists-orthotists', 'provide braces, splints and supports'], ['rehabilitation-doctors', 'lead medical care and coordinate the team'], ['psychologists-counsellors', 'support adjustment and wellbeing']],
        approach: 'Rehabilitation focuses on strength and mobility, learning new ways to do things, preventing pressure sores and infections, and getting back to family, school or work. Wheelchair seating, home changes and caregiver training make a large difference.',
        urgent: 'Call 112 or go to hospital after any suspected spinal injury. Seek urgent help for new weakness, fever, sudden severe headache or signs of infection.',
        faqs: [['Can therapy happen at home?', 'Much of it can. Therapists and nurses can visit, adapt the home and train caregivers, after the initial hospital stage.'], ['How do I prevent pressure sores?', 'Change position regularly, keep skin clean and dry, use the right cushion and mattress and check skin every day. A nurse or occupational therapist can teach you.'], ['Where can I get a wheelchair or braces?', 'Your therapist can recommend the right type, and orthotists and equipment suppliers can fit and supply it.']]
    },
    {
        slug: 'developmental-delay', name: 'Developmental delay',
        title: 'Developmental Delay in Children — Therapy in Nigeria',
        desc: 'Is your child late to sit, walk or talk? Learn about developmental delay and find verified paediatric therapists in Nigeria.',
        h1: 'Developmental delay: help for your child in Nigeria',
        intro: 'Children reach milestones such as sitting, walking, talking and playing at different ages, but if your child is behind in one or more areas, early therapy can help. A paediatric therapist can assess, explain and show you how to support development every day.',
        signs: ['Late to sit, crawl or walk', 'Few words or limited understanding for their age', 'Difficulty with play, feeding or dressing for their age', 'Poor coordination or balance', 'Slow to learn new skills compared with other children'],
        helps: [['occupational-therapists', 'support play, fine motor skills, feeding and daily routines'], ['physiotherapists', 'support movement, strength and walking'], ['speech-therapists', 'support talking, understanding and feeding'], ['special-educators', 'prepare children for learning'], ['behaviour-therapists', 'support behaviour and routines']],
        approach: 'Assessment looks at all areas of development, so you can see strengths and needs. Therapy is play-based and your involvement matters most: small activities repeated daily during bath time, meals and play.',
        urgent: '',
        faqs: [['What age should I seek help?', 'As soon as you notice a concern. You do not need to wait for a particular age, and early help is more effective.'], ['Which professional should we see first?', 'It depends on the main concern: movement (physiotherapy), play and daily skills (occupational therapy) or talking (speech therapy). A first conversation with any of them can help you decide.'], ['Can my child catch up?', 'Many children make good progress with early support. Your therapist can describe realistic goals for your child.']]
    },
    {
        slug: 'amputation-prosthetics', name: 'Amputation and prosthetics',
        title: 'Amputation Rehabilitation & Prosthetics in Nigeria',
        desc: 'Life after amputation in Nigeria: prosthetic limbs, physiotherapy and occupational therapy. Find verified prosthetists and rehabilitation specialists.',
        h1: 'Amputation rehabilitation and prosthetic limbs in Nigeria',
        intro: 'Losing a limb is a major change, and rehabilitation helps you recover strength, learn to use a prosthesis and return to daily life. RehabVerve helps you find verified prosthetists and rehabilitation specialists.',
        signs: ['Planning for or recovering from an amputation', 'Pain or sensation in the missing limb', 'Difficulty with balance and walking', 'A prosthesis that hurts or no longer fits', 'Low mood or worry about the future'],
        helps: [['prosthetists-orthotists', 'make, fit and adjust artificial limbs'], ['physiotherapists', 'build strength, balance and walking with a prosthesis'], ['occupational-therapists', 'help with daily tasks, home changes and return to work'], ['psychologists-counsellors', 'support emotional adjustment'], ['rehabilitation-doctors', 'manage pain and medical needs']],
        approach: 'Rehabilitation begins with wound healing and strengthening, then fitting and training with the prosthesis, adjusting as the limb changes shape. Peer support and counselling help many people through the adjustment.',
        urgent: 'Seek medical help urgently for a wound that is red, hot, swollen or discharging, or for fever.',
        faqs: [['How soon can I be fitted with a prosthesis?', 'It depends on healing, usually weeks to months after surgery. Your doctor, physiotherapist and prosthetist will advise.'], ['Will it hurt?', 'A new prosthesis can cause rubbing at first; your prosthetist will adjust it. Persistent pain should always be checked.'], ['Can I work again?', 'Many people return to work and sports with rehabilitation, a well-fitted prosthesis and sometimes workplace adjustments.']]
    },
    {
        slug: 'hearing-loss', name: 'Hearing loss',
        title: 'Hearing Loss in Nigeria — Hearing Tests & Aids',
        desc: 'Concerned about hearing loss? Learn the signs and find verified audiologists in Nigeria for hearing tests and hearing aids.',
        h1: 'Hearing loss: tests and hearing aids in Nigeria',
        intro: 'Hearing loss affects people of every age. It can make conversation, learning and work harder, but a hearing test is quick and there are many options to help. Find a verified audiologist for a hearing assessment.',
        signs: ['Asking people to repeat themselves', 'Turning the television up loud', 'A child who does not respond to sounds or is slow to talk', 'Ringing in the ears', 'Difficulty following conversation in noise'],
        helps: [['audiologists', 'test hearing, advise on hearing aids and manage tinnitus and balance'], ['speech-therapists', 'support speech and language development and listening skills'], ['special-educators', 'support learning, sign language and classroom adaptation']],
        approach: 'A hearing test shows what you can and cannot hear. Depending on the result, options include medical treatment, hearing aids, listening strategies and support at school or work.',
        urgent: 'Sudden hearing loss in one or both ears needs urgent medical attention.',
        faqs: [['Can children have hearing loss?', 'Yes. Ear infections, glue ear and other causes can reduce hearing, which in turn affects speech and learning. Ask for a hearing test if you are worried.'], ['Do hearing aids restore normal hearing?', 'They make sounds clearer and louder, which helps many people greatly, but they do not restore normal hearing. Your audiologist will explain what to expect.'], ['How often should I have my hearing checked?', 'If you are worried or over 60, consider a test every couple of years, and sooner if you notice changes.']]
    },
    {
        slug: 'dementia-care', name: 'Dementia and older-adult care',
        title: 'Dementia & Elderly Care in Nigeria — Home Support',
        desc: 'Caring for a parent with dementia or declining health in Nigeria: occupational therapy, nursing, nutrition and family support. Find verified professionals.',
        h1: 'Dementia and older-adult care at home in Nigeria',
        intro: 'When an older parent becomes forgetful or frail, families need practical help and support. Occupational therapists, nurses, physiotherapists and social workers can help keep your loved one safe, active and as independent as possible, and help you cope.',
        signs: ['Forgetting recent events, names or the way home', 'Difficulty with familiar tasks such as cooking or managing money', 'Confusion, mood or behaviour changes', 'Falls and difficulty walking safely', 'Caregiver tiredness and stress'],
        helps: [['occupational-therapists', 'adapt the home, routines and activities and train carers'], ['rehabilitation-nurses', 'provide nursing care and medicines support at home'], ['physiotherapists', 'improve strength, balance and falls prevention'], ['dietitians', 'advise on nutrition and swallowing'], ['social-workers', 'support caregivers and connect families with services'], ['rehabilitation-doctors', 'assess memory and manage health conditions']],
        approach: 'Support focuses on routines, safety and meaningful activity, plus rest and training for family caregivers. A doctor can assess memory problems and rule out treatable causes.',
        urgent: 'Seek medical help urgently for sudden confusion, a fall with injury, or severe change in behaviour.',
        faqs: [['Is forgetfulness always dementia?', 'No. Stress, poor sleep, medicines, infections and other conditions can affect memory. A doctor can assess and arrange tests.'], ['How can I make the home safer?', 'An occupational therapist can visit and suggest changes such as lighting, grab rails, removing trip hazards and labelling rooms.'], ['Who looks after the caregiver?', 'Caregiver support matters. Social workers and counsellors can help you share the load, find respite and look after your own wellbeing.']]
    }
];
