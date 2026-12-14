from app.graphs.study_room.graph import study_room_graph

# pyrefly: ignore[unannotated-return]
def main():
    image_data = study_room_graph.get_graph().draw_mermaid_png()

    with open("study_room_graph.png", "wb") as f:
        f.write(image_data)

    print("Graph saved as study_room_graph.png")


if __name__ == "__main__":
    main()