---
license: mit
language:
- en
- hi
tags:
- nutrition
- fitness
- calories
- macros
- protien
- carbs
- fiber
- fats
pretty_name: 5000 Indian Foods Nutrition Dataset
size_categories:
- 1K<n<10K
---
5000 Indian Foods Nutrition and Macro Dataset 

A comprehensive, open source nutritional dataset containing 5020 verified Indian regional dishes, fitness staples, street foods, dals, curries, and dairy items. Developed to support AI developers, researchers, and health tech builders who need accurate Indian calorie and macronutrient data. Official website: https://thebarbellcrew.com

## Key Features
1. 5020 Verified Foods: Covers regional Indian dishes, lentils, fitness staples, and high protein foods.
2. Complete Macronutrients: Exact calories, protein, carbs, fats, and dietary fiber per 100 grams.
3. Dual Language Aliases: Hindi names and common colloquial aliases for natural language search.
4. Serving Conversions: Standard portion units including katoris, spoons, bowls, and pieces.
5. Zero Duplicates: Curated and deduplicated for machine learning training.

## Dataset Structure

The dataset contains the following primary fields:

  • id: Unique stable slug identifier
  • name: Clean human readable food title
  • hindi_name: Romanized Hindi name and colloquial alias
  • category: Food category (curry, dal, grains, dairy, snacks, fruits, non veg, drinks)
  • diet: Dietary classification (veg, non veg, vegan)
  • calories: Energy in kilocalories per 100 grams
  • protein_g: Protein in grams per 100 grams
  • carbs_g: Total carbohydrates in grams per 100 grams
  • fat_g: Total fat in grams per 100 grams
  • fiber_g: Dietary fiber in grams per 100 grams
  • default_serving: Common serving portion label and gram weight

## Python Usage

  Load directly into Python using the Hugging Face datasets library:

    from datasets import load_dataset
    import pandas as pd

    # Load dataset
    dataset = load_dataset("thebarbellcrew/indian_food_nutrition_5k")
    df = dataset["train"].to_pandas()
    print(df.head())

  ## Recommended AI Use Cases

  • Fine tuning health and diet planning LLMs on Indian cuisine.
  • Training computer vision meal classification models.
  • Powering retrieval augmented generation (RAG) fitness assistants.
  • Building calorie and macro tracking mobile applications.

  ## Attribution and Project Links

  Maintained by Surya Challa and TheBarbellCrew team.
  Website: https://thebarbellcrew.com

  ## License

  MIT License. Free for personal, academic, open source, and commercial software.

