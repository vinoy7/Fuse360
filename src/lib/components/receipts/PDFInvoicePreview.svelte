<script>
    import { jsPDF } from "jspdf";


    let { orderDetails } = $props();

    export const generatePdf = () => {
        const doc = new jsPDF();


        doc.setFontSize(51);
        

        const pageWidth = doc.internal.pageSize.getWidth();
        const text = "INVOICE PDF";
        const textWidth = doc.getTextWidth(text);
        const x = (pageWidth - textWidth) / 2;
        const y = 100; // Vertical position

        doc.text(text, x, y);

        doc.output('dataurlnewwindow');
    };
</script>