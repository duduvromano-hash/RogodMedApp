const fs = require('fs');

// Configuration - using relative paths based on script location 
// The script will be in medical-app/scripts/
// The data file is in d:\AISTUDIO\word\questoes-formatadas.txt
// The output file is in d:\AISTUDIO\word\medical-app\database.json

const INPUT_FILE = 'd:/AISTUDIO/word/questoes-formatadas.txt';
const OUTPUT_FILE = 'd:/AISTUDIO/word/medical-app/database.json';

// Main execution
try {
    console.log(`Reading from: ${INPUT_FILE}`);
    const rawData = fs.readFileSync(INPUT_FILE, 'utf8');
    console.log(`File read. Size: ${rawData.length} bytes.`);

    const questions = parseQuestions(rawData);

    fs.writeFileSync(OUTPUT_FILE, JSON.stringify(questions, null, 2), 'utf8');
    console.log(`Successfully generated database with ${questions.length} questions.`);

} catch (error) {
    console.error('Error processing file:', error);
}

function parseQuestions(text) {
    // Split by the "Prova: " marker.
    // We add a unique separator because "Prova: " might appear in content (unlikely but possible).
    // The format is very consistent: lines 1, 35, 62, etc start with "Prova: ".
    // We can use a regex split that keeps the delimiter or manually scan.

    // Simple split:
    const blocks = text.split(/\n-{10,}\n/); // Split by separator line

    const questions = [];

    blocks.forEach((block, index) => {
        if (!block.trim()) return;

        const q = parseBlock(block, index);
        if (q) questions.push(q);
    });

    return questions;
}

function parseBlock(block, index) {
    try {
        const lines = block.split('\n');
        const q = {};

        let currentSection = 'meta';
        let buffer = [];

        // Helper to flush buffer
        const flush = (section) => {
            const content = buffer.join('\n').trim();
            buffer = [];
            if (!content) return;

            if (section === 'Enunciado') q.enunciado = content;
            else if (section === 'Comentário geral') q.comentarioGeral = content;
            else if (section === 'Análise das alternativas') q.analiseAlternativas = content; // Parsing this later?
            else if (section === 'Ponto-chave para prova') q.pontoChave = content;
        };

        // RegEx for single line metadata
        const metaRegex = /^(Prova|Ano|Questão|Área|Subárea|Tema|Palavras-chave|Resposta correta): (.*)/;

        // RegEx for section headers
        const sectionRegex = /^(Enunciado|Comentário geral|Análise das alternativas|Ponto-chave para prova):$/;

        // Alternatives storage
        q.alternativas = [];

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim();
            if (!line) {
                if (buffer.length > 0) buffer.push(''); // Retain paragraph breaks
                continue;
            }

            // Check for metadata
            const metaMatch = line.match(metaRegex);
            if (metaMatch && currentSection === 'meta') {
                const key = metaMatch[1];
                const value = metaMatch[2].trim();

                if (key === 'Palavras-chave') {
                    q.palavrasChave = value.split(/[;,]/).map(s => s.trim().replace(/\.$/, ''));
                } else if (key === 'Questão') {
                    q.numero = value;
                } else if (key === 'Resposta correta') {
                    q.gabarito = value;
                } else {
                    q[key.toLowerCase()] = value;
                }
                continue;
            }

            // Check for Section Headers
            const sectionMatch = line.match(sectionRegex);
            if (sectionMatch) {
                flush(currentSection);
                currentSection = sectionMatch[1];
                continue;
            }

            // Alternatives Detection (A) ...
            // Usually inside Enunciado or implicitly after it.
            // If we are in Enunciado section and see (A), switch to Alternatives logic
            const altMatch = line.match(/^\(([A-E])\) (.*)/);
            if (altMatch && (currentSection === 'Enunciado' || currentSection === 'alternativas')) {
                if (currentSection !== 'alternativas') {
                    flush(currentSection);
                    currentSection = 'alternativas';
                }
                q.alternativas.push({
                    letra: altMatch[1],
                    texto: altMatch[2]
                });
                continue;
            }

            // If in Alternatives section but line doesn't start with (X), append to last alternative
            if (currentSection === 'alternativas') {
                if (q.alternativas.length > 0) {
                    q.alternativas[q.alternativas.length - 1].texto += ' ' + line;
                }
                continue;
            }

            // Separator check
            if (line.match(/^-{10,}/) || line.match(/^─{10,}/)) {
                break; // End of block
            }

            // Add to buffer
            buffer.push(line);
        }

        flush(currentSection); // Flush last section

        // Post-processing
        if (q.analiseAlternativas) {
            // Split analysis by letter if needed, but for now keeping as text block might be safer 
            // as specific format can vary.
        }

        // Basic validation
        if (!q.enunciado || !q.gabarito) return null; // Valid blocks must have these

        return q;

    } catch (e) {
        console.error(`Error parsing block ${index}:`, e);
        return null;
    }
}
