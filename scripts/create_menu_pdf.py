from fpdf import FPDF

class PDF(FPDF):
    def header(self):
        self.set_font("helvetica", "B", 24)
        self.cell(0, 15, "EPICUREAN - NEW MENU ADDITIONS", align="C", new_x="LMARGIN", new_y="NEXT")
        self.set_font("helvetica", "I", 12)
        self.cell(0, 10, "A Taste of Paradise - Expanded Selection", align="C", new_x="LMARGIN", new_y="NEXT")
        self.ln(10)

menu_data = {
    "Starters": [
        ("Samosa Chaat", 150, "Crushed samosas topped with yogurt, tamarind and mint chutneys."),
        ("Hara Bhara Kebab", 180, "Classic spinach and green pea patties, lightly spiced."),
        ("Chicken 65", 250, "Spicy, deep-fried chicken bites with curry leaves."),
        ("Lamb Galouti Kebab", 320, "Melt-in-mouth ground lamb kebabs with aromatic spices."),
        ("Tandoori Prawns", 380, "Jumbo prawns marinated in yogurt and tandoori spices.")
    ],
    "Main Course": [
        ("Paneer Lababdar", 280, "Rich and creamy tomato and onion gravy with cottage cheese."),
        ("Bhindi Masala", 220, "Stir-fried okra with onions, tomatoes and dry spices."),
        ("Mutton Korma", 450, "Slow-cooked lamb in a rich cashew and caramelized onion sauce."),
        ("Goan Fish Curry", 420, "Tangy coconut-based fish curry with kokum and red chilies."),
        ("Vegetable Jalfrezi", 240, "Mixed vegetables tossed with bell peppers in a tangy sauce."),
        ("Lamb Vindaloo", 460, "Fiery Goan lamb curry with vinegar and red chilies.")
    ],
    "Breads": [
        ("Butter Naan", 60, "Soft, fluffy leavened bread brushed with butter."),
        ("Pudina Paratha", 80, "Layered whole wheat bread with dried mint leaves."),
        ("Cheese Garlic Naan", 120, "Naan stuffed with processed cheese and topped with garlic."),
        ("Keema Naan", 150, "Naan stuffed with spiced minced lamb.")
    ],
    "Desserts": [
        ("Gajar Ka Halwa", 150, "Classic Indian dessert made with grated carrots and milk."),
        ("Kulfi Falooda", 180, "Traditional Indian ice cream served with vermicelli and rose syrup."),
        ("Moong Dal Halwa", 160, "Rich sweet pudding made from split yellow lentils."),
        ("Shahi Tukda", 170, "Fried bread slices soaked in saffron milk and garnished with nuts.")
    ],
    "Drinks": [
        ("Mango Lassi", 120, "Sweet yogurt drink blended with alphonso mangoes."),
        ("Masala Chai", 80, "Indian spiced tea brewed with milk and aromatic aromatics."),
        ("Jaljeera", 90, "Refreshing cumin and mint flavored spiced water."),
        ("Thandai", 140, "Cold milk beverage flavored with nuts, seeds, and spices.")
    ]
}

pdf = PDF()
pdf.add_page()

for category, items in menu_data.items():
    pdf.set_font("helvetica", "B", 18)
    pdf.set_text_color(245, 158, 11) # Amber color
    pdf.cell(0, 10, category, new_x="LMARGIN", new_y="NEXT")
    pdf.set_text_color(0, 0, 0)
    pdf.ln(2)
    
    for item in items:
        name, price, desc = item
        pdf.set_font("helvetica", "B", 14)
        # Ensure Name and Price are rendered in the exact same text block so
        # pdf-parse extracts them as a single line for the Regex patterns.
        pdf.cell(0, 8, f"{name} - Rs. {price}", new_x="LMARGIN", new_y="NEXT")
        
        pdf.set_font("helvetica", "I", 11)
        pdf.set_text_color(100, 100, 100)
        pdf.multi_cell(0, 6, desc)
        pdf.set_text_color(0, 0, 0)
        pdf.ln(5)
        
    pdf.ln(5)

pdf.output("d:\\Vedant\\Project\\restaurant-ERP\\new_epicurean_menu.pdf")
print("PDF generation complete!")
