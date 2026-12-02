import pathlib
import struct
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN
from pptx.enum.shapes import MSO_SHAPE

# Palette harmonisee avec StagePilot (MASTER.md)
BG_PAPER = RGBColor(0xFA, 0xF8, 0xF5)
BG_CARD = RGBColor(0xFF, 0xFF, 0xFF)
BG_SUBTLE = RGBColor(0xF2, 0xEF, 0xE9)
INK_PRIMARY = RGBColor(0x14, 0x18, 0x20)
INK_SECONDARY = RGBColor(0x47, 0x55, 0x69)
BORDER_LINE = RGBColor(0xE2, 0xDD, 0xD5)
COBALT = RGBColor(0x1D, 0x4E, 0xD8)
EMERALD = RGBColor(0x06, 0x5F, 0x46)
AMBER = RGBColor(0x92, 0x40, 0x0E)
CRIMSON = RGBColor(0x9F, 0x12, 0x39)

prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)
blank_layout = prs.slide_layouts[6]

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIAGRAMS = ROOT / 'docs' / 'diagrams'
OUT_PATH = ROOT / 'docs' / 'StagePilot_Presentation.pptx'
TOTAL_SLIDES = 11


def get_png_size(img_path: pathlib.Path) -> tuple[int, int]:
    """Lit les dimensions (width, height) depuis l'en-tete IHDR d'un PNG."""
    with img_path.open('rb') as f:
        header = f.read(24)
    if len(header) < 24 or header[:8] != b'\x89PNG\r\n\x1a\n':
        raise ValueError(f'Fichier PNG invalide : {img_path}')
    return struct.unpack('>II', header[16:24])


def fit_picture(slide, img_path: pathlib.Path, box_left: float, box_top: float, box_w: float, box_h: float):
    """Insere une image centree dans le cadre sans debordement ni deformation."""
    if not img_path.exists():
        return
    px_w, px_h = get_png_size(img_path)
    scale = min(box_w / px_w, box_h / px_h)
    draw_w = px_w * scale
    draw_h = px_h * scale
    left = box_left + (box_w - draw_w) / 2
    top = box_top + (box_h - draw_h) / 2
    slide.shapes.add_picture(str(img_path), Inches(left), Inches(top), width=Inches(draw_w), height=Inches(draw_h))


def style_background(slide):
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = BG_PAPER


def add_header(slide, section_tag, title, slide_num):
    bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(13.333), Inches(0.08))
    bar.fill.solid()
    bar.fill.fore_color.rgb = COBALT
    bar.line.fill.background()

    tb_tag = slide.shapes.add_textbox(Inches(0.6), Inches(0.24), Inches(8.5), Inches(0.30))
    tf_tag = tb_tag.text_frame
    tf_tag.word_wrap = True
    tf_tag.margin_top = tf_tag.margin_bottom = 0
    p_tag = tf_tag.paragraphs[0]
    p_tag.text = section_tag.upper()
    p_tag.font.size = Pt(11)
    p_tag.font.bold = True
    p_tag.font.color.rgb = COBALT
    p_tag.font.name = "Calibri"

    tb_title = slide.shapes.add_textbox(Inches(0.6), Inches(0.50), Inches(12.1), Inches(0.62))
    tf_title = tb_title.text_frame
    tf_title.word_wrap = True
    tf_title.margin_top = tf_title.margin_bottom = 0
    p_t = tf_title.paragraphs[0]
    p_t.text = title
    p_t.font.size = Pt(27)
    p_t.font.bold = True
    p_t.font.color.rgb = INK_PRIMARY
    p_t.font.name = "Georgia"

    rule = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0.6), Inches(1.18), Inches(12.133), Inches(0.018))
    rule.fill.solid()
    rule.fill.fore_color.rgb = BORDER_LINE
    rule.line.fill.background()

    tb_foot = slide.shapes.add_textbox(Inches(0.6), Inches(7.10), Inches(12.133), Inches(0.28))
    tf_foot = tb_foot.text_frame
    tf_foot.margin_top = tf_foot.margin_bottom = 0
    p_f = tf_foot.paragraphs[0]
    p_f.text = f"StagePilot  |  Atelier Projet d'Integration  |  Slide {slide_num}/{TOTAL_SLIDES}"
    p_f.font.size = Pt(10)
    p_f.font.color.rgb = INK_SECONDARY
    p_f.alignment = PP_ALIGN.RIGHT


def add_card(slide, left, top, width, height, title, bullets, accent_color=COBALT, font_size=13.0):
    card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(left), Inches(top), Inches(width), Inches(height))
    card.adjustments[0] = 0.03
    card.fill.solid()
    card.fill.fore_color.rgb = BG_CARD
    card.line.color.rgb = BORDER_LINE
    card.line.width = Pt(1)

    strip = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(left), Inches(top), Inches(width), Inches(0.06))
    strip.fill.solid()
    strip.fill.fore_color.rgb = accent_color
    strip.line.fill.background()

    tb = slide.shapes.add_textbox(Inches(left + 0.25), Inches(top + 0.20), Inches(width - 0.50), Inches(height - 0.34))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_top = tf.margin_bottom = 0

    p0 = tf.paragraphs[0]
    p0.text = title
    p0.font.size = Pt(16)
    p0.font.bold = True
    p0.font.color.rgb = INK_PRIMARY
    p0.font.name = "Georgia"
    p0.space_after = Pt(10)

    for b in bullets:
        p = tf.add_paragraph()
        p.text = f"•  {b}"
        p.font.size = Pt(font_size)
        p.font.color.rgb = INK_SECONDARY
        p.font.name = "Calibri"
        p.space_after = Pt(7)


def add_diagram_frame(slide, left, top, width, height, title_txt, img_path):
    box = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(left), Inches(top), Inches(width), Inches(height))
    box.adjustments[0] = 0.02
    box.fill.solid()
    box.fill.fore_color.rgb = BG_CARD
    box.line.color.rgb = BORDER_LINE
    box.line.width = Pt(1)

    tb = slide.shapes.add_textbox(Inches(left + 0.20), Inches(top + 0.10), Inches(width - 0.40), Inches(0.32))
    tf = tb.text_frame
    tf.margin_top = tf.margin_bottom = 0
    p = tf.paragraphs[0]
    p.text = title_txt
    p.font.size = Pt(13)
    p.font.bold = True
    p.font.color.rgb = INK_PRIMARY
    p.font.name = "Georgia"

    fit_picture(slide, img_path, left + 0.16, top + 0.46, width - 0.32, height - 0.58)


# ==========================================================================
# SLIDE 1 : Page de Garde
# ==========================================================================
s1 = prs.slides.add_slide(blank_layout)
style_background(s1)

band = s1.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(0.32), Inches(7.5))
band.fill.solid()
band.fill.fore_color.rgb = INK_PRIMARY
band.line.fill.background()

tb1 = s1.shapes.add_textbox(Inches(1.1), Inches(1.4), Inches(10.8), Inches(2.2))
tf1 = tb1.text_frame
tf1.word_wrap = True
p = tf1.paragraphs[0]
p.text = "ATELIER PROJET D'INTEGRATION"
p.font.size = Pt(14)
p.font.bold = True
p.font.color.rgb = COBALT
p.space_after = Pt(14)

p2 = tf1.add_paragraph()
p2.text = "StagePilot"
p2.font.size = Pt(54)
p2.font.bold = True
p2.font.color.rgb = INK_PRIMARY
p2.font.name = "Georgia"
p2.space_after = Pt(10)

p3 = tf1.add_paragraph()
p3.text = "Plateforme Web de Gestion des Sujets & Demandes de Stage"
p3.font.size = Pt(24)
p3.font.color.rgb = INK_SECONDARY

meta_box = s1.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(1.1), Inches(4.55), Inches(10.8), Inches(1.75))
meta_box.adjustments[0] = 0.04
meta_box.fill.solid()
meta_box.fill.fore_color.rgb = BG_CARD
meta_box.line.color.rgb = BORDER_LINE
meta_box.line.width = Pt(1)

tb_meta = s1.shapes.add_textbox(Inches(1.45), Inches(4.80), Inches(10.1), Inches(1.3))
tfm = tb_meta.text_frame
tfm.word_wrap = True
for idx, line in enumerate([
    "Realise par : Firas Ben Yacoub",
    "Encadrante : Madame Nihel Sahli",
    "Livraison : Conception UML 2.5, Application Web MVP (Node.js + SQLite + GSAP) & 16 Tests E2E"
]):
    pm = tfm.paragraphs[0] if idx == 0 else tfm.add_paragraph()
    pm.text = line
    pm.font.size = Pt(15)
    pm.font.color.rgb = INK_PRIMARY if idx < 2 else INK_SECONDARY
    pm.font.bold = idx < 2
    pm.space_after = Pt(6)


# ==========================================================================
# SLIDE 2 : Introduction & Presentation du Projet
# ==========================================================================
s2 = prs.slides.add_slide(blank_layout)
style_background(s2)
add_header(s2, "1. Introduction", "Presentation generale du projet StagePilot", 2)

add_card(s2, 0.6, 1.48, 5.9, 5.35, "Contexte academique", [
    "Les etudiants doivent trouver et valider un stage obligatoire (Initiation, Perfectionnement ou PFE).",
    "Chaque candidature passe par un circuit officiel entre l'etudiant, l'entreprise d'accueil et le responsable des stages.",
    "StagePilot centralise ce processus dans une application web claire, tracee et accessible sans installation complexe.",
    "Approche MVP minimaliste : architecture transparente, testable et facilement maintenable."
], COBALT)

add_card(s2, 6.83, 1.48, 5.9, 5.35, "Acteurs couverts par le systeme", [
    "Etudiant : gere ses competences, consulte les sujets, depose ses demandes (motivation + lien CV) et suit la decision.",
    "Responsable des Stages : examine les dossiers recus, statue (Accepter / Refuser avec motif), gere les sujets et exporte en CSV.",
    "Entreprises & Organismes : associes a chaque sujet avec lieu, secteur, capacite d'accueil et encadrement.",
    "Systeme : garantit les regles metier (anti-doublon, places restantes, notifications et journal d'audit)."
], EMERALD)


# ==========================================================================
# SLIDE 3 : Problematique & Objectifs
# ==========================================================================
s3 = prs.slides.add_slide(blank_layout)
style_background(s3)
add_header(s3, "2. Problematique & Objectifs", "Pourquoi digitaliser les demandes de stage ?", 3)

add_card(s3, 0.6, 1.48, 5.9, 5.35, "Limites de l'existant (Problematique)", [
    "Dispersion des sujets entre courriels, affichages papier et messages informels.",
    "Manque de visibilite pour l'etudiant : impossible de savoir si sa demande a ete lue ou ou en est l'examen.",
    "Risque de doublons ou de candidatures sur des sujets deja pourvus ou clotures.",
    "Absence de motif structure lors d'un refus, de suivi centralise des CV et d'export administratif."
], CRIMSON)

add_card(s3, 6.83, 1.48, 5.9, 5.35, "Objectifs de StagePilot", [
    "Offrir un catalogue filtre des sujets disponibles avec places restantes et statut OUVERT/CLOTURE en temps reel.",
    "Aider l'etudiant avant soumission grace a un score transparent de compatibilite de competences (X/Y).",
    "Assurer un circuit complet : Soumission (avec lien CV) -> Triage -> Decision -> Notification -> Accord PDF.",
    "Garantir l'integrite des donnees (RBAC serveur, anti-doublon, decrementation atomique, audit et export CSV)."
], EMERALD)


# ==========================================================================
# SLIDE 4 : Solution Proposee
# ==========================================================================
s4 = prs.slides.add_slide(blank_layout)
style_background(s4)
add_header(s4, "3. Solution proposee", "StagePilot : un circuit de stage transparent et trace", 4)

add_card(s4, 0.6, 1.48, 3.85, 5.35, "1. Circuit du Dossier", [
    "Suivi visuel en 4 etapes : Soumise -> En examen -> Decision -> Accord.",
    "Animation fluide GSAP traduisant la progression reelle du dossier (scaleX + tampon).",
    "Affichage immediat du commentaire ou motif du responsable et du lien CV."
], COBALT)

add_card(s4, 4.74, 1.48, 3.85, 5.35, "2. Compatibilite & Regles", [
    "Calcul transparent par intersection entre competences etudiant et prerequis du sujet (X/Y).",
    "Verrouillage des sujets clotures (RG-02), anti-doublon (RG-03) et unicite d'affectation (RG-11).",
    "Decrementation atomique des places et auto-retrait des autres demandes des l'acceptation."
], AMBER)

add_card(s4, 8.88, 1.48, 3.85, 5.35, "3. Triage, Export & Accord", [
    "Espace Responsable en 3 onglets : Boite de triage, Gestion des sujets et Journal d'audit.",
    "Cloture / Reouverture manuelle des sujets et Export CSV UTF-8 pour la scolarite.",
    "Generation instantanee d'une Fiche d'Accord imprimable pour tout stage accepte."
], EMERALD)


# ==========================================================================
# SLIDE 5 : Principales Fonctionnalites
# ==========================================================================
s5 = prs.slides.add_slide(blank_layout)
style_background(s5)
add_header(s5, "4. Principales fonctionnalites", "Couverture du besoin principal et enrichissements", 5)

add_card(s5, 0.6, 1.48, 5.9, 5.35, "Espace Etudiant", [
    "Authentification JWT securisee (+ bascule rapide pour demonstration).",
    "Gestion dynamique de ses competences techniques et filtrage multicritere.",
    "Soumission d'une demande avec lettre de motivation et lien CV / portfolio optionnel (lienCv).",
    "Suivi en direct du statut (Circuit du Dossier), retrait possible avant decision.",
    "Impression de la Fiche Officielle d'Accord de Stage (@media print)."
], COBALT, font_size=12.8)

add_card(s5, 6.83, 1.48, 5.9, 5.35, "Espace Responsable des Stages", [
    "KPIs synthetiques animes (a traiter, acceptees, refusees, places disponibles).",
    "Boite de triage en vue scindee avec consultation du lien CV et decision (motifs obligatoires).",
    "Gestion des sujets : publication et bascule OUVERT / CLOTURE (PATCH /api/sujets/:id/statut).",
    "Export CSV UTF-8 authentifie (GET /api/export/demandes.csv) pour la scolarite.",
    "Journal d'Audit horodate tracant soumissions, decisions, statuts sujets et exports."
], EMERALD, font_size=12.8)


# ==========================================================================
# SLIDE 6 : Conception UML - Cas d'Utilisation & Etats-Transitions
# ==========================================================================
s6 = prs.slides.add_slide(blank_layout)
style_background(s6)
add_header(s6, "5. Conception UML (1/3)", "Cas d'utilisation & Cycle de vie (DemandeStage / SujetStage)", 6)

add_diagram_frame(s6, 0.6, 1.40, 5.9, 5.50, "Diagramme de Cas d'Utilisation UML 2.5", DIAGRAMS / 'diagramme_cas_utilisation.png')
add_diagram_frame(s6, 6.75, 1.40, 5.98, 5.50, "Diagramme d'Etats-Transitions UML 2.5", DIAGRAMS / 'diagramme_etats.png')


# ==========================================================================
# SLIDE 7 : Conception UML - Diagramme de Classes
# ==========================================================================
s7 = prs.slides.add_slide(blank_layout)
style_background(s7)
add_header(s7, "5. Conception UML (2/3)", "Diagramme de Classes UML 2.5 (Heritage, Stage, Convention & P2)", 7)

add_diagram_frame(s7, 0.6, 1.40, 12.133, 5.50, "Modele Domaine : Heritage Utilisateur, Multiplicites, Affectation RG-11 & Suivi P2", DIAGRAMS / 'diagramme_classes.png')


# ==========================================================================
# SLIDE 8 : Conception UML - Diagramme de Sequence
# ==========================================================================
s8 = prs.slides.add_slide(blank_layout)
style_background(s8)
add_header(s8, "5. Conception UML (3/3)", "Diagramme de Sequence : Workflow Complet StagePilot", 8)

add_diagram_frame(s8, 0.6, 1.40, 12.133, 5.50, "Cinematique : Catalogue, Candidature + CV, Triage, Bascule Sujet & Export CSV", DIAGRAMS / 'diagramme_sequence.png')


# ==========================================================================
# SLIDE 9 : Environnement Technique Utilise
# ==========================================================================
s9 = prs.slides.add_slide(blank_layout)
style_background(s9)
add_header(s9, "6. Environnement technique", "Une pile legere, native et facile a expliquer", 9)

add_card(s9, 0.6, 1.48, 3.85, 5.35, "Backend & API REST", [
    "Node.js v22 + Express 4 : routage REST modulaire (StageService).",
    "Authentification JWT (jsonwebtoken) et hachage bcryptjs.",
    "Endpoints metier : PATCH /api/sujets/:id/statut et GET /api/export/demandes.csv."
], COBALT)

add_card(s9, 4.74, 1.48, 3.85, 5.35, "Base de Donnees SQLite", [
    "Module natif node:sqlite (DatabaseSync) sans compilation C++.",
    "6 tables normalisees (PRAGMA foreign_keys = ON) + migration douce lienCv via PRAGMA table_info.",
    "Script seed.js fournissant un jeu de donnees mockees immediatement executable."
], EMERALD)

add_card(s9, 8.88, 1.48, 3.85, 5.35, "Frontend & Cible Production", [
    "Demo MVP : HTML5/CSS3 (MASTER.md), ES6 natif, GSAP 3.12.5, 16 tests E2E.",
    "Cible Industrielle P2/P3 : Angular / React (TS), Java Spring Boot & PostgreSQL.",
    "Transition facilite par la separation REST JSON & regles metier isolees."
], AMBER)


# ==========================================================================
# SLIDE 10 : Realisation & Tests
# ==========================================================================
s10 = prs.slides.add_slide(blank_layout)
style_background(s10)
add_header(s10, "7. Realisation", "Interfaces developpees & Validation par tests", 10)

add_card(s10, 0.6, 1.48, 5.9, 5.35, "Interfaces realisees", [
    "Espace Etudiant : competences, catalogue filtre, modal candidature avec lienCv et Circuit du Dossier.",
    "Fiche d'Accord Imprimable : document A4 pret pour impression PDF.",
    "Espace Responsable : onglets Boite de triage, Gestion des sujets (Cloturer/Reouvrir) et Journal d'audit.",
    "Export CSV en 1 clic (telechargement Bearer -> Blob UTF-8) et Centre de Notifications."
], COBALT, font_size=12.8)

add_card(s10, 6.83, 1.48, 5.9, 5.35, "Verification automatisee (16/16 PASS)", [
    "Auth JWT, compatibilite (4/4), soumission + exposition lienCv verifiees.",
    "Blocage doublons (409), sujets clotures (400), RBAC (403) et motif refus (400).",
    "Unicite affectation RG-11 : auto-retrait RETRAIT_AUTO et verrou double stage (409).",
    "Bascule statut sujet (PATCH /api/sujets/:id/statut) + traces audit.",
    "Export CSV UTF-8 (GET /api/export/demandes.csv) verifie sous controle RBAC."
], EMERALD, font_size=12.8)


# ==========================================================================
# SLIDE 11 : Conclusion & Perspectives
# ==========================================================================
s11 = prs.slides.add_slide(blank_layout)
style_background(s11)
add_header(s11, "8. Conclusion & Perspectives", "Bilan du MVP et evolutions futures", 11)

add_card(s11, 0.6, 1.48, 5.9, 5.35, "Bilan du travail realise", [
    "Reponse complete au processus demande : consultation, soumission (+ CV), triage, decision et accord A4.",
    "Conception UML 2.5 rigoureuse (heritage, Stage, Convention, extensions P2) alignee avec le code MVP.",
    "Code sobre, sans dependances lourdes, entierement maitrise pour les questions techniques.",
    "16/16 tests d'integration automatises valides avant livraison."
], EMERALD)

add_card(s11, 6.83, 1.48, 5.9, 5.35, "Perspectives d'evolution", [
    "Depot numerique du rapport final de stage et grille d'evaluation jury.",
    "Envoi automatique d'e-mails institutionnels lors des changements de statut.",
    "Tableaux de bord analytiques des taux de placement par filiere et entreprise.",
    "Signature electronique des conventions de stage."
], COBALT)

prs.save(str(OUT_PATH))
print("Saved presentation:", OUT_PATH)
