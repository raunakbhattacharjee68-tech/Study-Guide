from app.graphs.quiz_arena.graph import quiz_arena_graph

# pyrefly: ignore[unannotated-return]
def main():
    image_data = quiz_arena_graph.get_graph().draw_mermaid_png()

    with open("quiz_arena_graph.png", "wb") as f:
        f.write(image_data)

    print("Graph saved as quiz_arena_graph.png")


if __name__ == "__main__":
    main()